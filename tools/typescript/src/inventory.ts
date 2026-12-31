#!/usr/bin/env bun
/**
 * The inventory of Julia's own code (#1992, #2541; ported from `tools/python/inventory.py`, #829; the
 * tables and the export are `lib/inventory.ts`'s). See DOC.
 *
 * Tests: `inventory.test.ts` (the library) and `inventory_cli.test.ts` (this command, with stand-in
 * drivers and a scratch Julia checkout).
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, writeSync } from "node:fs";
import { homedir } from "node:os";
import { basename, extname, join } from "node:path";
import {
  Analysis,
  BUILD,
  COVERAGE,
  coverage,
  dumpCoverage,
  load,
  markdown,
  type Meta,
  MODULE,
  outcome,
  parseVersion,
  type PackagePin,
  type Pin,
  type Root,
  ROOTS,
  type Sources,
} from "../lib/inventory.ts";
import { fetchPinned, PACKAGES, readLock, realGit } from "../lib/julia_registry.ts";
import { writeErr, writeOut } from "../lib/output.ts";
import { pyText } from "../lib/pipes.ts";
import { pyDumps, pyRepr, pyValue } from "../lib/pyrepr.ts";
import { byCodePoint, Exit, isDir, referenceJulia, ROOT, splitLines } from "../lib/toolkit.ts";

export const DOC = `The inventory of Julia's own code (#1992, #2541): how much of the reference Julia's \`base/\` and
\`stdlib/\` lowers through Verne, statement by statement, and which gaps stop the rest. Its pages are
docs/design/base-inventory.md and docs/design/stdlib-inventory.md, which say what the numbers mean.

    bun tools/typescript/src/inventory.ts sources ROOT     the code: \`base/\` from the Julia checkout at the
                                                           reference Julia's commit; \`stdlib/\`'s packages,
                                                           in-tree ones from the checkout and the others
                                                           fetched at their pins
    bun tools/typescript/src/inventory.ts split ROOT       the detectors' cases, then each statement and its forms
    bun tools/typescript/src/inventory.ts measure ROOT     each file through the syntax driver, each statement
                                                           through the lower driver (Base's in \`Base\`; about
                                                           10 minutes)
    bun tools/typescript/src/inventory.ts analyze ROOT     the page's tables, as Markdown, and the diagnostics
    bun tools/typescript/src/inventory.ts all ROOT...      sources, split and measure, for each ROOT in turn
    bun tools/typescript/src/inventory.ts coverage ROOT... [--out FILE]
                                                           the per-file export for the trajectory console's
                                                           coverage map (default docs/design/inventory-coverage.json)

ROOT is \`base\`, \`stdlib\` or \`packages\`: the corpus's packages outside Julia's tree (#4082), each
fetched at the commit tests/conformance/corpus/packages.tsv pins (\`corpus_packages.ts\` writes it), its
tree checked, into build/inventory/cache/ (never run), with its sets and pin in meta.json; lowered as
\`Main\`'s, as the stdlib is. Everything is written under build/inventory/ROOT/ (git-ignored): the code
in \`base/\`, \`stdlib/NAME/src/\` or \`packages/NAME/src/\`, \`stmts.tsv\` (the split), \`results.tsv\` and \`parse.tsv\` (the
measurement) and \`meta.json\` (what was measured, by which Verne and Julia, when). The external
stdlib packages are shallow clones in build/inventory/cache/, kept between runs and never edited.

The drivers are \`bazel-bin\`'s \`lower_driver_unproved\` and \`syntax_driver_unproved\` (build them
first), or those in \`--drivers DIR\`. \`--verne\` names the Verne they were built from (default: HEAD).
Base's statements are lowered as \`Base\`'s own code (\`ir T base\`, #2449); a stdlib package's as
\`Main\`'s, as \`lower::in_module\` knows no other module. Every Julia and driver run is under
tools/shell/probe.sh's memory cap.`;

export const USAGE =
  "usage: inventory.ts [-h] [--julia-src JULIA_SRC] [--ref REF] [--drivers DRIVERS] [--verne VERNE] [--reuse] [--out OUT]\n" +
  "                    {sources,split,measure,analyze,all,coverage} {base,stdlib,packages} [{base,stdlib,packages} ...]";

const OPTIONS = `positional arguments:
  {sources,split,measure,analyze,all,coverage}
  {base,stdlib,packages}

options:
  -h, --help            show this help message and exit
  --julia-src JULIA_SRC
                        a checkout of JuliaLang/julia
  --ref REF             its commit to read (default: the reference Julia's)
  --drivers DRIVERS     a directory with lower_driver_unproved and syntax_driver_unproved (default:
                        bazel-bin's, copied to build/inventory/bin)
  --verne VERNE         the Verne the drivers were built from (default: HEAD)
  --reuse               measure: keep the last outcomes of each file whose statements and drivers are
                        unchanged
  --out OUT             where \`coverage\` writes`;

export const COMMANDS = ["sources", "split", "measure", "analyze", "all", "coverage"] as const;
export type Command = (typeof COMMANDS)[number];

const PROBE = join(ROOT, "tools/shell/probe.sh");
const JULIA_PROBE = join(ROOT, "tools/shell/julia_probe.sh");
const SPLIT = join(ROOT, "tools/julia/inventory_split.jl");
const SPLIT_TEST = join(ROOT, "tools/julia/inventory_split_test.jl");
const JULIA_SRC = join(homedir(), "git/julia");

/** What the command reaches outside itself; tests replace it. */
export interface Env {
  /** build/inventory: each root's directory, the cache and the drivers' copies. */
  build: string;
  /** A driver's run under the memory cap, its input on standard input: its output's lines, or null past `timeout` seconds. */
  runDriver(prog: string, input: string, timeout: number): Promise<string[] | null>;
  /** `split`'s Julia runs: the detectors' test, then the split of a root's code into OUT. */
  splitRoot(code: string, out: string): void;
  /** The reference Julia's commit, as it reports it. */
  juliaCommit(): string;
  referenceJulia(): string;
  /** HEAD, short. */
  gitHead(): string;
  /** Today, as YYYY-MM-DD. */
  today(): string;
  /** bazel-bin's drivers, copied to DIR. */
  copyDrivers(dir: string): void;
  err(text: string): void;
  /** The corpus's lock, which the `packages` root measures (default tests/conformance/corpus/packages.tsv). */
  packagesLock?: string;
}

/** Python's CalledProcessError's text, for a meta's `not_measured`. */
class CalledProcessError extends Error {
  constructor(cmd: string[], status: number | null) {
    super(`Command ${pyValue(cmd)} returned non-zero exit status ${status ?? -1}.`);
  }
}

function run(cmd: string[], opts: { cwd?: string; input?: Buffer | string; stdout?: "pipe" | "inherit" | number } = {}): Buffer {
  const [prog = "", ...args] = cmd;
  const done = spawnSync(prog, args, {
    cwd: opts.cwd,
    input: opts.input,
    stdio: ["pipe", opts.stdout ?? "pipe", "inherit"],
    maxBuffer: 1 << 30,
  });
  if (done.status !== 0) throw new CalledProcessError(cmd, done.status);
  return done.stdout ?? Buffer.alloc(0);
}

/** A run that is killed, with its whole process group, past `timeout` seconds (Python's `subprocess.run(timeout=…)`, which leaves a grandchild running). */
function runFor(cmd: string[], input: string, timeout: number): Promise<Buffer | null> {
  const [prog = "", ...args] = cmd;
  return new Promise((resolve) => {
    const child = spawn(prog, args, { detached: true, stdio: ["pipe", "pipe", "pipe"] });
    const chunks: Buffer[] = [];
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      try {
        if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
      } catch {}
    }, timeout * 1000);
    child.stdout.on("data", (b: Buffer) => chunks.push(b));
    child.stderr.resume();
    child.stdin.on("error", () => {});
    child.stdin.end(input);
    child.on("close", () => {
      clearTimeout(timer);
      resolve(late ? null : Buffer.concat(chunks));
    });
  });
}

const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function realEnv(root = ROOT): Env {
  return {
    build: BUILD,
    runDriver: async (prog, input, timeout) => {
      const out = await runFor([PROBE, "--mem", "1G", prog], input, timeout);
      return out === null ? null : splitLines(pyText(out));
    },
    splitRoot: (code, out) => {
      run([PROBE, "--mem", "1G", JULIA_PROBE, SPLIT_TEST], { stdout: "inherit" });
      const fd = openSync(out, "w");
      try {
        run([PROBE, "--mem", "1G", JULIA_PROBE, SPLIT, code], { stdout: fd });
      } finally {
        closeSync(fd);
      }
    },
    juliaCommit: () => run([JULIA_PROBE, "-e", "print(Base.GIT_VERSION_INFO.commit)"]).toString("utf8").trim(),
    referenceJulia,
    gitHead: () => run(["git", "-C", root, "rev-parse", "--short=10", "HEAD"]).toString("utf8").trim(),
    today: () => localDate(new Date()),
    copyDrivers: (dir) => {
      for (const k of ["lower", "syntax"]) {
        // Bazel's outputs are read-only, and a copy keeps the mode: the last run's copy is removed
        // first, or this one can't overwrite it.
        const dest = join(dir, `${k}_driver_unproved`);
        rmSync(dest, { force: true });
        const src = join(root, `bazel-bin/crates/verne/${k}/driver/${k}_driver_unproved`);
        copyFileSync(src, dest);
        chmodSync(dest, statSync(src).mode & 0o7777);
      }
    },
    err: writeErr,
  };
}

/** `git archive REF PATH` of the Julia checkout, unpacked into DEST (read-only for the checkout). */
export function archive(src: string, ref: string, path: string, dest: string): void {
  const tar = run(["git", "-C", src, "archive", ref, path]);
  mkdirSync(dest, { recursive: true });
  run(["tar", "-x", "-C", dest], { input: tar });
}

/** A shallow clone of an external stdlib package at its pinned commit, in the cache: its directory. Throws as Python's did. */
export function fetch(build: string, name: string, pin: Pin): string {
  for (const k of ["sha", "url"] as const) if (pin[k] === undefined) throw new Error(pyRepr(k));
  const sha = pin.sha ?? "";
  const d = join(build, "cache", `${name}-${sha.slice(0, 12)}`);
  if (existsSync(join(d, ".git"))) {
    const head = spawnSync("git", ["-C", d, "rev-parse", "HEAD"], { encoding: "utf8" });
    if (head.stdout.trim() === sha) return d;
  }
  rmSync(d, { recursive: true, force: true });
  mkdirSync(d, { recursive: true });
  const git = ["git", "-C", d];
  run([...git, "init", "-q"]);
  run([...git, "fetch", "-q", "--depth", "1", pin.url ?? "", sha]);
  run([...git, "checkout", "-q", "--detach", "FETCH_HEAD"]);
  return d;
}

/** `shutil.copytree(src, dest, ignore=keep_jl)`: the `.jl` files, and every directory that may hold them. */
export function copyJl(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(src).sort(byCodePoint)) {
    const from = join(src, name);
    if (isDir(from)) copyJl(from, join(dest, name));
    else if (name.endsWith(".jl")) copyFileSync(from, join(dest, name));
  }
}

/** The code of ROOT under build/inventory/ROOT/, and what it is: the meta's `sources`. */
export function sources(env: Env, root: Root, src: string, ref: string): Sources {
  const d = join(env.build, root);
  rmSync(join(d, root), { recursive: true, force: true });
  mkdirSync(d, { recursive: true });
  if (root === "base") {
    archive(src, ref, "base", d);
    return { julia_ref: ref };
  }
  if (root === "packages") return packageSources(env, d, ref);
  const tmp = join(d, "tmp");
  rmSync(tmp, { recursive: true, force: true });
  archive(src, ref, "stdlib", tmp);
  const packages: Record<string, string> = {};
  const external: Record<string, Pin> = {};
  const skipped: Record<string, string> = {};
  for (const name of readdirSync(join(tmp, "stdlib")).sort(byCodePoint)) {
    const p = join(tmp, "stdlib", name);
    if (isDir(p) && isDir(join(p, "src"))) {
      copyJl(join(p, "src"), join(d, "stdlib", name, "src"));
      packages[name] = "in-tree";
    } else if (extname(name) === ".version" && name !== ".version") {
      const stem = basename(name, ".version");
      const pin = parseVersion(readFileSync(p, "utf8"));
      let c: string;
      try {
        c = fetch(env.build, stem, pin);
      } catch (e) {
        skipped[stem] = `not fetched: ${e instanceof Error ? e.message : String(e)}`;
        continue;
      }
      if (!isDir(join(c, "src"))) {
        skipped[stem] = "no src/ at the pin";
        continue;
      }
      copyJl(join(c, "src"), join(d, "stdlib", stem, "src"));
      packages[stem] = "external";
      external[stem] = pin;
    }
  }
  rmSync(tmp, { recursive: true, force: true });
  return { julia_ref: ref, packages, external, not_measured: skipped };
}

/**
 * The corpus's packages (#4082): each package the lock pins, shallow-cloned at its commit into the cache
 * (its tree checked; kept between runs, never run), its `src/` copied to `packages/NAME/src/`. The meta
 * records each one's pin and sets; one that can't be fetched, or has no `src/`, is not measured.
 */
function packageSources(env: Env, d: string, ref: string): Sources {
  const lock = env.packagesLock ?? join(ROOT, PACKAGES);
  const { rows } = readLock(readFileSync(lock, "utf8"), lock);
  const packages: Record<string, string> = {};
  const pins: Record<string, PackagePin> = {};
  const sets: Record<string, string[]> = {};
  const skipped: Record<string, string> = {};
  for (const r of rows) {
    sets[r.name] = r.sets;
    let folder: string;
    try {
      folder = fetchPinned(realGit, join(env.build, "cache", `pkg-${r.name}-${r.tree.slice(0, 12)}`), r);
    } catch (e) {
      skipped[r.name] = `not fetched: ${e instanceof Error ? e.message : String(e)}`;
      continue;
    }
    if (!isDir(join(folder, "src"))) {
      skipped[r.name] = "no src/ at the pin";
      continue;
    }
    copyJl(join(folder, "src"), join(d, "packages", r.name, "src"));
    packages[r.name] = "registry";
    pins[r.name] = { version: r.version, repo: r.repo, ...(r.subdir ? { subdir: r.subdir } : {}), tree: r.tree, commit: r.commit };
  }
  return { julia_ref: ref, packages, pins, sets, not_measured: skipped };
}

export function split(env: Env, root: Root): void {
  const d = join(env.build, root);
  env.splitRoot(join(d, root), join(d, "stmts.tsv"));
}

const digest = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 16);

/**
 * Each file through the syntax driver (`validate`; parse.tsv: the file, its error count or -1 when the
 * driver timed out or gave no answer, and the first error), each statement through one lower driver
 * session a file (`ir`, which lowers a statement with the globals defined so far and runs it). Writes
 * results.tsv: stmts.tsv's columns, then the outcome (`timeout`, or `module` for a module statement,
 * measured by its body's statements). With `reuse`, a file whose statements (their byte ranges) are
 * those of the last measurement, made by the same drivers, keeps its outcomes and its parse row: only its
 * forms are read again. Returns the drivers' digests, for meta.json.
 */
export async function measure(env: Env, root: Root, drivers: string, reuse = false): Promise<Record<string, string>> {
  const d = join(env.build, root);
  const lower = join(drivers, "lower_driver_unproved");
  const syntax = join(drivers, "syntax_driver_unproved");
  const hashes = { lower: digest(lower), syntax: digest(syntax) };
  const old = new Map<string, string[][]>();
  const oldParse = new Map<string, string>();
  const meta: Meta = existsSync(join(d, "meta.json")) ? JSON.parse(readFileSync(join(d, "meta.json"), "utf8")) : {};
  const sorted = (x: Record<string, string>) => JSON.stringify(Object.entries(x).sort(([a], [b]) => byCodePoint(a, b)));
  const same = meta.drivers !== undefined && meta.drivers !== null && sorted(meta.drivers) === sorted(hashes);
  if (reuse && existsSync(join(d, "results.tsv")) && same) {
    for (const line of splitLines(readFileSync(join(d, "results.tsv"), "utf8"))) {
      const r = line.split("\t");
      old.set(r[0] ?? "", [...(old.get(r[0] ?? "") ?? []), r]);
    }
    const text = readFileSync(join(d, "parse.tsv"), "utf8");
    for (const line of text.split(/(?<=\n)/)) if (line !== "") oldParse.set(line.split("\t")[0] ?? "", line);
  }
  const word = MODULE[root] ? ` ${MODULE[root]}` : "";
  const rows = splitLines(readFileSync(join(d, "stmts.tsv"), "utf8")).map((x) => x.split("\t"));
  const byFile = new Map<string, string[][]>();
  for (const r of rows) byFile.set(r[0] ?? "", [...(byFile.get(r[0] ?? "") ?? []), r]);
  const out = openSync(join(d, "results.tsv"), "w");
  const parse = openSync(join(d, "parse.tsv"), "w");
  const key6 = (rs: string[][]) => JSON.stringify(rs.map((r) => r.slice(0, 6)));
  try {
    for (const [f, rs] of [...byFile.entries()].sort((a, b) => byCodePoint(a[0], b[0]))) {
      const was = old.get(f) ?? [];
      const kept = oldParse.get(f);
      if (kept !== undefined && key6(was) === key6(rs)) {
        writeSync(parse, kept);
        writeSync(out, rs.map((r, k) => `${[...r, was[k]?.[7] ?? ""].join("\t")}\n`).join(""));
        continue;
      }
      const text = readFileSync(join(d, f));
      const v = await env.runDriver(syntax, `validate ${text.toString("hex")}\n`, 300);
      if (!v || v.length === 0) {
        // a timeout, or no answer: the file counts as not parsed (-1)
        writeSync(parse, `${f}\t-1\t${v === null ? "timeout" : "no answer"}\n`);
      } else {
        const errs = (v[0] ?? "").split(";").filter((x) => x.includes(",error,"));
        writeSync(parse, `${f}\t${errs.length}\t${errs[0] ?? "-"}\n`);
      }
      const todo = rs.filter((r) => !(r[6] ?? "").split(/\s+/).includes("head:module"));
      const ir = todo.map((r) => {
        const start = Number(r[4]);
        return `ir ${text.subarray(start, start + Number(r[5])).toString("hex")}${word}\n`;
      });
      let got = todo.length > 0 ? await env.runDriver(lower, ir.join(""), 300) : [];
      if (got === null || got.length !== todo.length) {
        got = [];
        for (const line of ir) {
          const g = await env.runDriver(lower, line, 60);
          got.push(g && g.length > 0 ? (g[0] ?? "") : "timeout");
        }
      }
      const res = new Map<string, string>();
      todo.forEach((r, k) => {
        const g = got[k] ?? "";
        res.set(r[2] ?? "", g === "timeout" ? g : outcome(g));
      });
      writeSync(out, rs.map((r) => `${[...r, res.get(r[2] ?? "") ?? "module"].join("\t")}\n`).join(""));
      env.err(`${f} ${rs.length}\n`);
    }
  } finally {
    closeSync(out);
    closeSync(parse);
  }
  return hashes;
}

export class UsageError extends Error {}

export interface Args {
  command: Command;
  roots: Root[];
  juliaSrc: string;
  ref: string | null;
  drivers: string | null;
  verne: string | null;
  reuse: boolean;
  out: string;
}

const STRINGS: Record<string, "juliaSrc" | "ref" | "drivers" | "verne" | "out"> = {
  "--julia-src": "juliaSrc",
  "--ref": "ref",
  "--drivers": "drivers",
  "--verne": "verne",
  "--out": "out",
};

/** The command line, as argparse read it (but no abbreviations of an option). */
export function parseArgs(argv: string[]): Args | "help" {
  const pos: string[] = [];
  const opts: Record<string, string> = {};
  let reuse = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "-h" || arg === "--help") return "help";
    if (arg === "--") {
      pos.push(...argv.slice(i + 1));
      break;
    }
    if (!arg.startsWith("-") || arg === "-") {
      pos.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const [flag, inline] = eq >= 0 ? [arg.slice(0, eq), arg.slice(eq + 1)] : [arg, null];
    if (flag === "--reuse") {
      if (inline !== null) throw new UsageError(`argument --reuse: ignored explicit argument '${inline}'`);
      reuse = true;
      continue;
    }
    const key = STRINGS[flag];
    if (key === undefined) throw new UsageError(`unrecognized arguments: ${arg}`);
    const value = inline ?? argv[++i];
    if (value === undefined || (inline === null && value.startsWith("-") && value !== "-")) {
      throw new UsageError(`argument ${flag}: expected one argument`);
    }
    opts[key] = value;
  }
  const [command, ...roots] = pos;
  if (command === undefined) throw new UsageError("the following arguments are required: command, roots");
  if (!(COMMANDS as readonly string[]).includes(command)) {
    throw new UsageError(`argument command: invalid choice: ${pyRepr(command)} (choose from ${COMMANDS.map((c) => pyRepr(c)).join(", ")})`);
  }
  if (roots.length === 0) throw new UsageError("the following arguments are required: roots");
  for (const r of roots) {
    if (!(ROOTS as readonly string[]).includes(r)) {
      throw new UsageError(`argument roots: invalid choice: ${pyRepr(r)} (choose from ${ROOTS.map((c) => pyRepr(c)).join(", ")})`);
    }
  }
  return {
    command: command as Command,
    roots: roots as Root[],
    juliaSrc: opts.juliaSrc ?? JULIA_SRC,
    ref: opts.ref ?? null,
    drivers: opts.drivers ?? null,
    verne: opts.verne ?? null,
    reuse,
    out: opts.out ?? COVERAGE,
  };
}

/** meta.json as Python's `json.dumps(meta, indent=1)` wrote it. */
const writeMeta = (path: string, meta: Meta) => writeFileSync(path, `${pyDumps(meta, { indent: 1, ensureAscii: true })}\n`);

export async function main(argv: string[], env: Env = realEnv()): Promise<number> {
  let args: Args | "help";
  try {
    args = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    writeErr(`${USAGE}\ninventory.ts: error: ${e.message}\n`);
    return 2;
  }
  if (args === "help") {
    writeOut(`${USAGE}\n\n${DOC.split("\n\n")[0]}\n\n${OPTIONS}\n`);
    return 0;
  }
  try {
    if (args.command === "coverage") {
      writeFileSync(args.out, dumpCoverage(coverage(args.roots, env.build)));
      return 0;
    }
    let drivers = args.drivers;
    if (drivers === null && (args.command === "measure" || args.command === "all")) {
      drivers = join(env.build, "bin");
      mkdirSync(drivers, { recursive: true });
      env.copyDrivers(drivers);
    }
    for (const root of args.roots) {
      const d = join(env.build, root);
      const metaPath = join(d, "meta.json");
      let meta: Meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, "utf8")) : {};
      if (args.command === "sources" || args.command === "all") {
        const ref = args.ref ?? env.juliaCommit();
        meta = { root, julia: env.referenceJulia(), sources: sources(env, root, args.juliaSrc, ref) };
        mkdirSync(d, { recursive: true });
        writeMeta(metaPath, meta);
      }
      if (args.command === "split" || args.command === "all") split(env, root);
      if (args.command === "measure" || args.command === "all") {
        const hashes = await measure(env, root, drivers ?? "", args.reuse);
        Object.assign(meta, {
          verne: args.verne ?? env.gitHead(),
          measured: env.today(),
          module: MODULE[root] ? "Base" : "Main",
          drivers: hashes,
        });
        writeMeta(metaPath, meta);
      }
      if (args.command === "analyze") {
        const { rows, parse } = load(d);
        writeOut(markdown(new Analysis(rows, parse), root, meta.sources ?? null));
      }
    }
  } catch (e) {
    if (e instanceof Exit) return e.status;
    if (e instanceof CalledProcessError) {
      writeErr(`inventory.ts: ${e.message}\n`);
      return 1;
    }
    throw e;
  }
  return 0;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));

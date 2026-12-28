#!/usr/bin/env bun
/**
 * How far `using PKG` gets through each stdlib package's module body (#2355, layer 7): for each package of
 * the pinned stdlib, the statements of `src/PKG.jl`'s module body that run before the first stop, out of
 * all of them, and the stop as the development mode (#2879) names it: the refusal or exception, and the
 * place and statement it stopped at (inside an included file, when that is where it stopped).
 *
 * The count is found by cuts: the module body cut short after k statements, closed with `end`, is loaded
 * in place of the package's own file (a copy of the stdlib where the package is copied and every other
 * package is a link, `VERNE_STDLIB`). A cut that loads ran all k; the first cut that stops holds the
 * statement that stopped as its last. Cuts stop monotonically, so a binary search finds it in about
 * log2(n) runs. The statements and their byte ranges come from the reference Julia's parser
 * (`tools/julia/module_stmts.jl`), so the cuts are rc1's statements, docstrings and all.
 *
 * Every run (Julia's and Verne's) is inside a 1 GB cap (`tools/shell/probe.sh`).
 *
 *     bun tools/typescript/src/stdlib_reach.ts [--no-build] [--verne BIN] [--stdlib DIR] [--json] [PKG...]
 *
 * With no PKG, every package with a `src/PKG.jl`. `--no-build` uses the binary as built; else it builds
 * `//crates/verne/cli/verne:verne_lib` first. `--stdlib` defaults to the built pinned stdlib
 * (`bazel-bin/bazel/julia/stdlib`). Prints a Markdown table, or `--json` the rows.
 *
 * Tests: `stdlib_reach.test.ts`.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { DEV_ENV, type DevNote, devNote } from "../lib/verne_dev.ts";
import { Exit, ROOT } from "../lib/toolkit.ts";
import { capped } from "./julia_tests.ts";

const SPLITTER = join(ROOT, "tools", "julia", "module_stmts.jl");
/** Seconds a Verne run may take before it counts as a stop. */
const RUN_SECONDS = 120;
/** Packages measured at once. */
const JOBS = 4;

/** A statement of a module body: its index (from 1), first line, byte range `[start, end)`, first line's text. */
export interface Stmt {
  index: number;
  line: number;
  start: number;
  end: number;
  text: string;
}

/** `module_stmts.jl`'s output: each file's statements, or null for a file with no module. */
export function parseStmts(tsv: string): Map<string, Stmt[] | null> {
  const out = new Map<string, Stmt[] | null>();
  for (const line of tsv.split("\n")) {
    if (line === "") continue;
    const [file, index, ln, start, end, ...text] = line.split("\t");
    if (file === undefined || index === undefined) continue;
    if (index === "nomodule") {
      out.set(file, null);
      continue;
    }
    const list = out.get(file) ?? [];
    list.push({ index: Number(index), line: Number(ln), start: Number(start), end: Number(end), text: text.join("\t") });
    out.set(file, list);
  }
  return out;
}

/** The file cut short after its body's first `k` statements, with the module closed. */
export function cut(source: Buffer, stmts: Stmt[], k: number): Buffer {
  const first = stmts[0];
  if (first === undefined) return source;
  const upTo = k === 0 ? first.start : (stmts[k - 1]?.end ?? source.length);
  return Buffer.concat([source.subarray(0, upTo), Buffer.from("\nend\n")]);
}

/**
 * The statements that run before the first stop, given that all `n` don't: the greatest k with `ran(k)`,
 * by binary search, taking `ran(0)` as true (an empty body that stops is a stop at the first statement).
 */
export async function reach(n: number, ran: (k: number) => Promise<boolean>): Promise<number> {
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (await ran(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** One package's measurement. */
export interface Row {
  pkg: string;
  /** Statements that ran before the first stop; `total` when the whole package loads. */
  ran: number;
  total: number;
  /** The statement of the module body that stopped, by its index and first line. */
  stopped?: Stmt;
  /** What the development mode said of the whole load's stop. */
  note?: DevNote;
  /** The stop's first `ERROR:` line, for a stop the development mode doesn't describe (a timeout, a crash). */
  error?: string;
}

interface Outcome {
  ok: boolean;
  stderr: string;
}

async function load(verne: string, stdlib: string, pkg: string, work: string): Promise<Outcome> {
  const main = join(work, "main.jl");
  writeFileSync(main, `using ${pkg}\n`);
  const proc = Bun.spawn(capped([verne, main], RUN_SECONDS), {
    env: { ...process.env, ...DEV_ENV, VERNE_STDLIB: stdlib },
    stdout: "ignore",
    stderr: "pipe",
  });
  const stderr = await new Response(proc.stderr).text();
  return { ok: (await proc.exited) === 0, stderr };
}

/** A copy of the stdlib for one package's cuts: the package copied, every other package a link. */
function stdlibFor(stdlib: string, pkg: string, work: string): string {
  const lib = join(work, "stdlib");
  cpSync(join(stdlib, pkg), join(lib, pkg), { recursive: true, dereference: true });
  // Bazel's outputs are read-only, and so is their copy: the cuts rewrite the package's file, and the copy is removed.
  const writable = (path: string) => {
    const dir = statSync(path).isDirectory();
    chmodSync(path, dir ? 0o755 : 0o644);
    if (dir) for (const e of readdirSync(path)) writable(join(path, e));
  };
  writable(join(lib, pkg));
  for (const other of readdirSync(stdlib)) if (other !== pkg) symlinkSync(join(stdlib, other), join(lib, other));
  return lib;
}

const firstError = (stderr: string) => stderr.split("\n").find((l) => l.startsWith("ERROR:"));

/** Places the stop names are written in, shortened to start at the package's directory. */
const short = (place: string, stdlib: string) => place.split(`${stdlib}/`).join("");

async function measure(verne: string, stdlib: string, pkg: string, stmts: Stmt[]): Promise<Row> {
  const work = mkdtempSync(join(tmpdir(), `stdlib_reach_${pkg}_`));
  try {
    const lib = stdlibFor(stdlib, pkg, work);
    const whole = await load(verne, lib, pkg, work);
    if (whole.ok) return { pkg, ran: stmts.length, total: stmts.length };
    const file = join(lib, pkg, "src", `${pkg}.jl`);
    const source = readFileSync(file);
    // Each stop's report by its cut; the first cut that stops is the one whose stop is reported, since a
    // later statement could stop differently (the whole load's stop is the cut of all n).
    const stops = new Map<number, string>([[stmts.length, whole.stderr]]);
    const ran = await reach(stmts.length, async (k) => {
      writeFileSync(file, cut(source, stmts, k));
      const out = await load(verne, lib, pkg, work);
      if (!out.ok) stops.set(k, out.stderr);
      return out.ok;
    });
    const stderr = stops.get(ran + 1) ?? whole.stderr;
    const note = devNote(stderr);
    if (note?.at !== undefined) note.at = short(note.at, lib);
    const row: Row = { pkg, ran, total: stmts.length, stopped: stmts[ran] };
    if (note !== undefined) row.note = note;
    else row.error = firstError(stderr) ?? `no report (exit status not 0)`;
    return row;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Cell text with `|` escaped, at most `width` characters. */
const cell = (s: string, width = 80) => (s.length > width ? `${s.slice(0, width - 1)}…` : s).replaceAll("|", "\\|");

/** The refusal's code (`R4102`), else the exception, else the error line. */
export function stopName(row: Row): string {
  const code = /^(R\d+)/.exec(row.note?.refusal ?? "")?.[1];
  if (code !== undefined) return code;
  if (row.note?.exception !== undefined) return row.note.exception;
  return row.error ?? "";
}

/** The rows as a Markdown table, in the order given. */
export function table(rows: Row[]): string {
  const out = ["| Package | Ran | Stops at statement | Stop | Where |", "|---|---|---|---|---|"];
  for (const r of rows) {
    if (r.ran === r.total && r.stopped === undefined) {
      out.push(`| ${r.pkg} | ${r.ran}/${r.total} | (loads) | | |`);
      continue;
    }
    const at = r.stopped === undefined ? "" : `${r.stopped.index} (line ${r.stopped.line}): \`${cell(r.stopped.text, 50)}\``;
    const where = r.note?.at === undefined ? "" : `${r.note.at}${r.note.statement === undefined ? "" : `: \`${cell(r.note.statement.trim(), 50)}\``}`;
    out.push(`| ${r.pkg} | ${r.ran}/${r.total} | ${at} | ${cell(stopName(r))} | ${where} |`);
  }
  return out.join("\n");
}

async function main(argv: string[]): Promise<number> {
  let build = true;
  let json = false;
  let verne = join(ROOT, "bazel-bin", cratePath("cli"), "verne", "verne");
  let stdlib = join(ROOT, "bazel-bin", "bazel", "julia", "stdlib");
  const pkgs: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    if (a === "--no-build") build = false;
    else if (a === "--json") json = true;
    else if (a === "--verne") verne = argv[++i] ?? "";
    else if (a === "--stdlib") stdlib = argv[++i] ?? "";
    else if (a.startsWith("-")) throw new Exit(`error: unknown option ${a}`, 2);
    else pkgs.push(a);
  }
  if (build) {
    const b = spawnSync("bazel", ["build", "//crates/verne/cli/verne:verne_lib"], { cwd: ROOT, stdio: "inherit" });
    if (b.status !== 0) throw new Exit("error: the build failed", 1);
  }
  if (!existsSync(verne) || !existsSync(stdlib)) throw new Exit(`error: no ${existsSync(verne) ? stdlib : verne}`, 2);
  const all = pkgs.length > 0 ? pkgs : readdirSync(stdlib).filter((p) => existsSync(join(stdlib, p, "src", `${p}.jl`))).sort();
  const files = all.map((p) => join(stdlib, p, "src", `${p}.jl`));
  const [cmd = "", ...args] = capped([join(ROOT, "tools", "shell", "julia_probe.sh"), SPLITTER, ...files], 600);
  const split = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
  if (split.status !== 0) throw new Exit(`error: module_stmts.jl failed:\n${split.stderr}`, 1);
  const stmts = parseStmts(split.stdout);
  const rows: Row[] = new Array(all.length);
  let next = 0;
  const worker = async () => {
    while (next < all.length) {
      const i = next++;
      const pkg = all[i] ?? "";
      const list = stmts.get(files[i] ?? "");
      rows[i] = list == null ? { pkg, ran: 0, total: 0, error: "no module in its file" } : await measure(verne, stdlib, pkg, list);
      process.stderr.write(`${pkg}: ${rows[i]?.ran}/${rows[i]?.total}\n`);
    }
  };
  await Promise.all(Array.from({ length: JOBS }, worker));
  console.log(json ? JSON.stringify(rows, null, 2) : table(rows));
  return 0;
}

if (import.meta.main) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (e) {
    if (e instanceof Exit) {
      console.error(e.message);
      process.exitCode = e.status;
    } else throw e;
  }
}

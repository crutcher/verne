#!/usr/bin/env bun
/**
 * The corpus's packages outside Julia's tree (#4082): their lock, from General. See DOC.
 *
 * Tests: `corpus_packages.test.ts` (a scratch registry, a scratch Julia tree and a scratch repository).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  closure,
  compatMisses,
  locate,
  type Git,
  type LockHead,
  PACKAGE_ROOTS,
  PACKAGES,
  type Pinned,
  parseVer,
  readLock,
  readRoots,
  realGit,
  Registry,
  writeLock,
} from "../lib/julia_registry.ts";
import { writeErr, writeOut } from "../lib/output.ts";
import { byCodePoint, referenceJulia, ROOT } from "../lib/toolkit.ts";

export const DOC = `The corpus's packages outside Julia's tree (#4082, #4010): the roots in
${PACKAGE_ROOTS} (a package and the sets it is in), and their lock, ${PACKAGES}: every package
the roots need, by strong deps from Julia's General registry, less the stdlibs, each at its newest release
that admits the reference Julia, pinned to its repository, tree and commit. A package no root names is in
the set \`deps\`. This lock is interim: #4020's \`corpus.ts units\` adopts it.

    bun tools/typescript/src/corpus_packages.ts lock [--update] [--registry DIR]
        resolve the roots again and write the lock. The registry is a shallow clone of General at the
        lock's commit (--update: at General's head) in build/corpus/registry/, or --registry DIR as it is.
        The commit of each package's tree is found by its release's tag, checked by the tree, or by a
        search of its history, in build/corpus/locate/NAME/ (git objects only; nothing in them is run);
        a row whose release is unchanged keeps its commit without asking the network.
    bun tools/typescript/src/corpus_packages.ts check
        the lock against the roots, offline: each root is locked with its sets, nothing else has a
        root's set, and each package's \`requires\` are locked.

Each package gets its newest release alone, not by a resolve; \`lock\` prints where that breaks a
dependent's [compat] (it matters to the load and tests rungs, not to parse and lower). The inventory's
\`packages\` root fetches and measures what the lock pins (\`inventory.ts all packages\`).`;

export const USAGE = "usage: corpus_packages.ts {lock,check} [--update] [--registry DIR] [--julia-src DIR] [--julia-ref REF]";

export const GENERAL = "https://github.com/JuliaRegistries/General.git";

/** What the command reaches outside itself; tests replace it. */
export interface Env {
  root: string;
  build: string;
  git: Git;
  /** The reference Julia's version (`1.14.0-rc2`) and its commit. */
  julia: () => { version: string; commit: string };
  juliaSrc: string;
  err: (s: string) => void;
}

export function realEnv(): Env {
  return {
    root: ROOT,
    build: join(ROOT, "build/corpus"),
    git: realGit,
    julia: () => {
      const probe = join(ROOT, "tools/shell/probe.sh");
      const r = spawnSync(probe, ["--mem", "1G", join(ROOT, "tools/shell/julia_probe.sh"), "-e", "print(Base.GIT_VERSION_INFO.commit)"], { encoding: "utf8" });
      if (r.status !== 0) throw new Error(`the reference Julia's commit: ${r.stderr.trim()}`);
      return { version: referenceJulia(), commit: r.stdout.trim() };
    },
    juliaSrc: join(process.env.HOME ?? "", "git/julia"),
    err: writeErr,
  };
}

/** The stdlib packages' names at a commit of a Julia checkout: its `stdlib/` folders and `NAME.version` pins. */
export function stdlibNames(git: Git, src: string, ref: string): Set<string> {
  const out = git(["ls-tree", `${ref}:stdlib`], src);
  if (out === null) throw new Error(`${src}: no stdlib/ at ${ref}`);
  const names = new Set<string>();
  for (const line of out.split("\n")) {
    // `MODE TYPE SHA\tNAME`: a package's folder, or its `NAME.version` pin
    const [meta, name] = line.split("\t");
    if (name === undefined) continue;
    if (meta?.split(" ")[1] === "tree") names.add(name);
    else if (name.endsWith(".version") && name !== ".version") names.add(name.slice(0, -".version".length));
  }
  return names;
}

/** A shallow clone of the registry at `ref` (a commit, or `HEAD`), reused when it is there: its folder and commit. */
export function registryAt(env: Env, url: string, ref: string): { dir: string; commit: string } {
  const named = (c: string) => join(env.build, "registry", `General-${c.slice(0, 12)}`);
  if (ref !== "HEAD" && existsSync(join(named(ref), "Registry.toml"))) return { dir: named(ref), commit: ref };
  const tmp = join(env.build, "registry", "fetching");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const step = (args: string[]) => {
    const r = env.git(args, tmp);
    if (r === null) throw new Error(`git ${args.join(" ")} failed in ${tmp}`);
    return r.trim();
  };
  step(["init", "-q"]);
  step(["fetch", "-q", "--depth", "1", url, ref]);
  step(["checkout", "-q", "--detach", "FETCH_HEAD"]);
  const commit = step(["rev-parse", "HEAD"]);
  const dir = named(commit);
  if (existsSync(join(dir, "Registry.toml"))) rmSync(tmp, { recursive: true, force: true });
  else {
    rmSync(dir, { recursive: true, force: true });
    renameSync(tmp, dir);
  }
  return { dir, commit };
}

/** `lock`: resolve the roots and write the lock. Returns the exit status. */
export function lock(env: Env, opts: { update: boolean; registry: string | null; juliaRef: string | null }): number {
  const rootsPath = join(env.root, PACKAGE_ROOTS);
  const lockPath = join(env.root, PACKAGES);
  const roots = readRoots(readFileSync(rootsPath, "utf8"), rootsPath);
  const old = existsSync(lockPath) ? readLock(readFileSync(lockPath, "utf8"), lockPath) : null;
  let reg: { dir: string; commit: string; url: string };
  if (opts.registry !== null) {
    const commit = env.git(["rev-parse", "HEAD"], opts.registry)?.trim() ?? "";
    reg = { dir: opts.registry, commit, url: env.git(["remote", "get-url", "origin"], opts.registry)?.trim() ?? GENERAL };
  } else {
    const url = old?.head.registry.url ?? GENERAL;
    reg = { ...registryAt(env, url, opts.update || old === null ? "HEAD" : old.head.registry.commit), url };
  }
  const julia = env.julia();
  const ref = opts.juliaRef ?? julia.commit;
  const members = closure(new Registry(reg.dir), roots, stdlibNames(env.git, env.juliaSrc, ref), parseVer(julia.version));
  const kept = new Map((old?.rows ?? []).map((r) => [`${r.uuid} ${r.version} ${r.tree}`, r]));
  const rows: Pinned[] = [];
  const lost: string[] = [];
  for (const m of members) {
    const { deps: _d, compat: _c, ...rest } = m;
    const was = kept.get(`${m.uuid} ${m.version} ${m.tree}`);
    const at = was && was.repo === m.repo ? { commit: was.commit, how: was.found } : locate(env.git, join(env.build, "locate", m.name), m);
    if (at === null) {
      lost.push(`${m.name} ${m.version}: no commit of ${m.repo} has its tree ${m.tree}`);
      continue;
    }
    rows.push({ ...rest, commit: at.commit, found: at.how });
  }
  if (lost.length > 0) {
    env.err(`corpus_packages.ts: not locked, as these releases' commits weren't found:\n${lost.map((l) => `  ${l}\n`).join("")}`);
    return 1;
  }
  const head: LockHead = { registry: { url: reg.url, commit: reg.commit }, julia: { version: julia.version, commit: ref } };
  writeFileSync(lockPath, writeLock(head, rows));
  const bySet = new Map<string, number>();
  for (const r of rows) for (const s of r.sets) bySet.set(s, (bySet.get(s) ?? 0) + 1);
  const misses = compatMisses(members);
  env.err(`${rows.length} packages (${[...bySet].sort(([a], [b]) => byCodePoint(a, b)).map(([s, n]) => `${s} ${n}`).join(", ")}); `
    + `registry ${reg.commit.slice(0, 10)}; ${rows.filter((r) => r.found === "search").length} found by search\n`);
  if (misses.length > 0) env.err(`${misses.length} picks outside a dependent's [compat]:\n${misses.map((m) => `  ${m}\n`).join("")}`);
  return 0;
}

/** `check`: the lock's faults against the roots, one a line; none when it holds. */
export function check(rootsText: string, lockText: string): string[] {
  const roots = readRoots(rootsText);
  const { rows } = readLock(lockText);
  const byName = new Map(rows.map((r) => [r.name, r]));
  const faults: string[] = [];
  const rootSets = new Set(roots.flatMap((r) => r.sets));
  for (const r of roots) {
    const got = byName.get(r.name);
    if (got === undefined) faults.push(`${r.name}: a root, not in the lock`);
    else if (!r.sets.every((s) => got.sets.includes(s))) faults.push(`${r.name}: the roots put it in ${r.sets.join(",")}, the lock in ${got.sets.join(",")}`);
  }
  const named = new Set(roots.map((r) => r.name));
  for (const row of rows) {
    if (!named.has(row.name) && row.sets.some((s) => rootSets.has(s))) faults.push(`${row.name}: in ${row.sets.join(",")}, but no root names it`);
    for (const d of row.requires) if (!byName.has(d)) faults.push(`${row.name}: requires ${d}, which isn't locked`);
  }
  return faults;
}

export function main(argv: string[], env: Env = realEnv()): number {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv, allowPositionals: true,
      options: { update: { type: "boolean" }, registry: { type: "string" }, "julia-src": { type: "string" }, "julia-ref": { type: "string" }, help: { type: "boolean", short: "h" } },
    });
  } catch (e) {
    writeErr(`${USAGE}\ncorpus_packages.ts: error: ${e instanceof Error ? e.message : String(e)}\n`);
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.help) {
    writeOut(`${USAGE}\n\n${DOC}\n`);
    return 0;
  }
  const [command, ...rest] = positionals;
  if (rest.length > 0 || (command !== "lock" && command !== "check")) {
    writeErr(`${USAGE}\ncorpus_packages.ts: error: one command, lock or check\n`);
    return 2;
  }
  if (values["julia-src"] !== undefined) env = { ...env, juliaSrc: values["julia-src"] };
  try {
    if (command === "lock") return lock(env, { update: values.update ?? false, registry: values.registry ?? null, juliaRef: values["julia-ref"] ?? null });
    const faults = check(readFileSync(join(env.root, PACKAGE_ROOTS), "utf8"), readFileSync(join(env.root, PACKAGES), "utf8"));
    for (const f of faults) env.err(`corpus_packages.ts check: ${f}\n`);
    return faults.length > 0 ? 1 : 0;
  } catch (e) {
    env.err(`corpus_packages.ts: ${e instanceof Error ? e.message : String(e)}\n`);
    return 1;
  }
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

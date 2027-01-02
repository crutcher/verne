#!/usr/bin/env bun
/**
 * One command for the generated files (#4424, #3390): whatever is checked in and made by a tool is made again, in the order
 * in which one reads another, and only what is out of date.
 *
 *     bun tools/typescript/src/renew.ts                renew what is stale, and say what was written
 *     bun tools/typescript/src/renew.ts --check        write nothing; exit 1 if anything is stale (static presubmit)
 *     bun tools/typescript/src/renew.ts --list         each generator in its order, its outputs and what it reads
 *     bun tools/typescript/src/renew.ts --grow         also ask Verne again which statements of Base it takes
 *                                                      (`prelude/files.jl`), after a change that lets it take more
 *     bun tools/typescript/src/renew.ts --julia PATH   move to the Julia at PATH: the pin, the prelude's pins, and every
 *                                                      table; then what a person has to look at (docs/julia-bump.md)
 *     bun tools/typescript/src/renew.ts --fresh [BIN]  whether a built Verne starts from the tree's prelude
 *                                                      (`lib/stored_fresh.ts`; julia_tests.ts and binary_check.ts ask it)
 *
 * **In the middle of a merge, a rebase or a cherry-pick** it first settles the conflicts in generated files, whichever side
 * they come from, as either is only a draft of what it then writes. Git's driver (`generated.ts --driver`) does so already
 * for two changes to one file; what is left for here is a file that one side removed, such as the numbered files of
 * `prelude/files/`, which are the pieces of one file now. Files written by hand that are still in conflict stop it, since
 * the generators read them.
 *
 * The list of generators, their keys and their runs are `generated.ts`'s.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { staleStored } from "../lib/stored_fresh.ts";
import { haveReferenceJulia, referenceJulia, ROOT } from "../lib/toolkit.ts";
import { fix, generators, main as generated, mergedAsGenerated } from "./generated.ts";
import { type Block, blocks, FILES_DIR, sources, FILES } from "./prelude.ts";
import { TRIG_KERNELS } from "./prelude_trig.ts";

const git = (...args: string[]) => {
  const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr.trim()}`);
  return r.stdout;
};
const lines = (s: string) => s.split("\n").filter(Boolean);

/** What to do with each path in conflict, from `git ls-files -u`: a generated file keeps a side, a piece of an older branch's
 * `prelude/files/` goes, and the rest is a person's. */
export function settling(unmerged: string[], generated: ReadonlySet<string>): { keep: Map<string, "ours" | "theirs">; drop: string[]; left: string[] } {
  const stages = new Map<string, Set<string>>();
  for (const l of unmerged) {
    const m = /^\d+ [0-9a-f]+ ([123])\t(.*)$/.exec(l);
    if (m) stages.set(m[2]!, (stages.get(m[2]!) ?? new Set()).add(m[1]!));
  }
  const keep = new Map<string, "ours" | "theirs">();
  const drop: string[] = [], left: string[] = [];
  for (const [path, at] of stages) {
    if (path.startsWith(`${FILES_DIR}/`)) drop.push(path);
    else if (!generated.has(path)) left.push(path);
    else if (at.has("2") || at.has("3")) keep.set(path, at.has("2") ? "ours" : "theirs");
    else drop.push(path);
  }
  return { keep, drop, left };
}

/** Settles the generated files in conflict. What is left is a person's. */
function settle(): string[] {
  const { keep, drop, left } = settling(lines(git("ls-files", "-u")), new Set(mergedAsGenerated()));
  for (const [path, side] of keep) git("checkout", `--${side}`, "--", path);
  if (keep.size > 0) git("add", "--", ...keep.keys());
  const old = [...new Set([...drop, ...lines(git("ls-files", "--", `${FILES_DIR}/`))])];
  if (old.length > 0) git("rm", "-q", "-f", "--ignore-unmatch", "--", ...old);
  rmSync(join(ROOT, FILES_DIR), { recursive: true, force: true });
  if (keep.size + old.length > 0) console.log(`settled ${keep.size} generated file(s) in conflict, and removed ${old.length} of an older layout`);
  return left;
}

/** How many commits changed the crates since `files.jl` was written. */
function grown(): void {
  const at = spawnSync("git", ["log", "-1", "--format=%H", "--", FILES], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
  if (at === "") return;
  const n = lines(git("log", "--format=%h", `${at}..HEAD`, "--", ":(glob)crates/verne/*/src/**", ":(glob)crates/verne/*/builtins.tsv")).length;
  if (n > 0) console.log(`note: ${n} commit(s) changed the crates since ${FILES} was written: Verne may take more of Base now (renew.ts --grow)`);
}

function list(): number {
  let n = 0;
  for (const g of generators()) {
    if (g.command === null) {
      console.log(`--  ${g.gen}\n      not rerun: ${g.needs}\n      writes ${g.outputs.join(", ")}`);
      continue;
    }
    const reads = [...(g.inputs ?? [])];
    console.log(`${String(++n).padStart(2)}  ${g.gen}${g.keyed ? " (slow: by its key)" : ""}${g.builds ? ` (after ${g.builds})` : ""}`);
    if (reads.length > 0) console.log(`      reads ${reads.length > 4 ? `${reads.slice(0, 3).join(", ")} and ${reads.length - 3} more` : reads.join(", ")}`);
    console.log(`      writes ${g.outputs.length === 0 ? "nothing but its key" : g.outputs.length > 4 ? `${g.outputs.slice(0, 3).join(", ")} and ${g.outputs.length - 3} more` : g.outputs.join(", ")}`);
  }
  return 0;
}

// ---- Another Julia

/** Where `want`'s lines stand in `text`, as the line of the first, nearest to `near`; null where they don't. */
export function findLines(want: string[], text: string[], near: number): number | null {
  let best: number | null = null;
  for (let i = 0; i + want.length <= text.length; i++) {
    if (text[i] !== want[0] || !want.every((l, k) => text[i + k] === l)) continue;
    if (best === null || Math.abs(i + 1 - near) < Math.abs(best - near)) best = i + 1;
  }
  return best;
}

/** One pin moved to where its text stands in the new Julia's file: its new first line, or null where the text is gone.
 * `old` is the old Julia's file, in which an `expanded` pin's own lines stand, since its block holds what they make. */
export function movedPin(b: Block, old: string[] | null, now: string[] | null): number | null {
  if (now === null) return null;
  const want = b.expanded || b.made ? old?.slice(b.from - 1, b.to) : b.lines;
  if (want === undefined || want.length === 0) return null;
  return findLines(want, now, b.from);
}

const baseOf = (julia: string): string | null => {
  const r = spawnSync(julia, ["--startup-file=no", "-e", 'print(normpath(joinpath(Sys.BINDIR, Base.DATAROOTDIR, "julia")))'], { encoding: "utf8" });
  return r.status === 0 && existsSync(r.stdout) ? r.stdout : null;
};
const versionOf = (julia: string) => spawnSync(julia, ["--startup-file=no", "-e", "print(VERSION)"], { encoding: "utf8" }).stdout?.trim() ?? "";

/** Moves the pins of the prelude's hand-written files. What it can't move is returned, for a person. */
function repin(before: string | null, after: string): { moved: number; gone: string[] } {
  const text = (share: string | null, file: string) => (share !== null && existsSync(join(share, file)) ? readFileSync(join(share, file), "utf8").split("\n") : null);
  let moved = 0;
  const gone: string[] = [];
  for (const file of [...sources().filter((s) => s.file !== FILES).map((s) => s.file), TRIG_KERNELS]) {
    const own = readFileSync(join(ROOT, file), "utf8");
    const at = own.split("\n");
    for (const b of blocks(file, own).blocks) {
      const to = movedPin(b, text(before, b.rc1), text(after, b.rc1));
      if (to === null) {
        gone.push(`${file}:${b.line}: ${b.rc1}:${b.from}-${b.to}`);
        continue;
      }
      if (to === b.from) continue;
      at[b.line - 1] = at[b.line - 1]!.replace(`:${b.from}-${b.to}`, `:${to}-${to + b.to - b.from}`);
      moved++;
    }
    if (at.join("\n") !== own) writeFileSync(join(ROOT, file), at.join("\n"));
  }
  return { moved, gone };
}

/** What `--julia` leaves to a person, with the page that says how. */
const BY_HAND = [
  "what changed between the two in Base, file by file: `tools/shell/drift.sh`, and a row of docs/julia-versions.md for each line it lists",
  "the lines above that say `gone`: a definition of the prelude that the new Julia writes differently, so its meaning may differ",
  "git diff of crates/verne/lower/prelude/files.jl: what goes in of Base's files now, and what no longer does",
  "the specs and proofs that say what the old one did, a layer at a time, and the version tags (`version_tags.ts`)",
  "the sources and hashes in MODULE.bazel, the profile in tests/conformance/profiles/, the values that follow the build ids (tests/typehash/)",
  "the expected outputs (`tests/conformance/regenerate.sh`) and Julia's own tests (files.txt, passing.txt): read each difference",
];

function toJulia(path: string): number {
  const julia = resolve(path);
  const version = versionOf(julia);
  if (version === "") {
    console.error(`renew.ts --julia: ${path} doesn't say its version`);
    return 2;
  }
  const was = referenceJulia();
  const before = spawnSync(join(ROOT, "tools/shell/julia_probe.sh"), ["--bindir"], { cwd: ROOT, encoding: "utf8" });
  const oldShare = before.status === 0 ? join(dirname(before.stdout.trim()), "share/julia") : null;
  const share = baseOf(julia);
  if (share === null) {
    console.error(`renew.ts --julia: no share/julia/base beside ${path}`);
    return 2;
  }
  console.log(`from Julia ${was} to ${version}`);
  if (oldShare === null) console.log(`the old Julia isn't installed here: an \`expanded\` pin can't be moved without it`);
  const { moved, gone } = repin(oldShare, share);
  writeFileSync(join(ROOT, "tools/reference_julia"), `${version}\n`);
  console.log(`${moved} pin(s) of the small prelude moved to their lines in ${version}; ${gone.length} gone`);
  for (const g of gone) console.log(`  gone: ${g}`);
  // The tools read `JULIA` and the pin when they start, so the rest is a run of its own.
  const rest = spawnSync(process.execPath, [import.meta.path], { cwd: ROOT, stdio: "inherit", env: { ...process.env, JULIA: julia } });
  const changed = lines(git("diff", "--stat", "HEAD"));
  console.log(`\nagainst HEAD:\n${changed.join("\n")}`);
  console.log(`\nFor a person (docs/julia-bump.md):\n${BY_HAND.map((l) => `- ${l}`).join("\n")}`);
  return rest.status ?? 1;
}

// ---- The command

/** The prelude's pinned text against the reference Julia's own (`prelude.ts --check`). */
const preludeCheck = () => (spawnSync(process.execPath, [join(ROOT, "tools/typescript/src/prelude.ts"), "--check"], { cwd: ROOT, stdio: "inherit" }).status === 0 ? 0 : 1);

/** The reference Julia's binary where `$JULIA` names another one: the tools take `$JULIA` as it is, so they would leave out
 * every comparison with Julia. Null where `$JULIA` isn't set or is the reference, or where no reference is installed. */
function otherThanJulia(): string | null {
  if (process.env.JULIA === undefined || haveReferenceJulia()) return null;
  const r = spawnSync(join(ROOT, "tools/shell/julia_probe.sh"), ["--bindir"], { cwd: ROOT, encoding: "utf8" });
  return r.status === 0 ? join(r.stdout.trim(), "julia") : null;
}

function check(more: string[]): number {
  const julia = otherThanJulia();
  if (julia !== null) {
    console.log(`$JULIA isn't Julia ${referenceJulia()}, so this runs with ${julia}`);
    return spawnSync(process.execPath, [import.meta.path, "--check", ...more], { cwd: ROOT, stdio: "inherit", env: { ...process.env, JULIA: julia } }).status ?? 1;
  }
  const have = haveReferenceJulia();
  let bad = generated(["--check", ...more]) === 0 ? 0 : 1;
  if (have && preludeCheck() !== 0) bad = 1;
  const { keep, drop } = settling(lines(git("ls-files", "-u")), new Set(mergedAsGenerated()));
  if (keep.size + drop.length > 0) {
    console.log(`${keep.size + drop.length} generated file(s) are in conflict`);
    bad = 1;
  }
  grown();
  if (!have) console.log(`\nNOT CHECKED, since Julia ${referenceJulia()} isn't installed: the prelude's text against Julia's, and every generator that says "skipped" above`);
  if (bad) console.log("\nSomething is stale: bun tools/typescript/src/renew.ts");
  return bad;
}

const USAGE = "usage: renew.ts [--check [--rerun-keyed] | --list | --grow | --julia PATH | --fresh [BIN]]";

export function main(argv: string[]): number {
  const [mode, ...rest] = argv;
  if (mode === "--check" && rest.every((a) => a === "--rerun-keyed")) return check(rest);
  if (mode === "--list" && rest.length === 0) return list();
  if (mode === "--julia" && rest.length === 1) return toJulia(rest[0]!);
  if (mode === "--fresh" && rest.length <= 1) {
    const binary = rest[0] ?? join(ROOT, "bazel-bin", cratePath("cli"), "verne", "verne");
    const why = existsSync(binary) ? staleStored(binary) : "it isn't built";
    console.log(why === null ? `${binary}: it starts from the tree's prelude` : `${binary}: ${why}`);
    return why === null ? 0 : 1;
  }
  if (argv.length > 1 || (mode !== undefined && mode !== "--grow")) {
    console.error(USAGE);
    return 2;
  }
  const left = settle();
  if (left.length > 0) {
    console.log(`still in conflict, and written by hand; settle these first, then run this again:\n${left.map((l) => `  ${l}`).join("\n")}`);
    return 1;
  }
  const failed = fix([], true, false, mode === "--grow" ? generators().filter((g) => g.grows).map((g) => g.gen) : []);
  if (mode !== "--grow") grown();
  return failed || (haveReferenceJulia() ? preludeCheck() : 0);
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

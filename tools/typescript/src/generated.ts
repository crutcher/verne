#!/usr/bin/env bun
/**
 * The generated files, and a check that each matches its generator (#141; ported from
 * `tools/python/generated.py`, #829). `renew.ts` is the command that renews them all and that presubmit runs; this is the
 * list it works from, and the finer commands.
 *
 *     bun tools/typescript/src/generated.ts           list each generator, its outputs, and what it needs
 *     bun tools/typescript/src/generated.ts --check   rerun each unkeyed generator that can run here and report
 *                                                     any output that differs from the checked-in file; compare
 *                                                     each keyed one's key, running nothing
 *     bun tools/typescript/src/generated.ts --check --rerun-keyed
 *                                                     the same, and rerun the keyed generators too (presubmit's
 *                                                     full run with PRESUBMIT_FRESH=1 asks for it)
 *     bun tools/typescript/src/generated.ts --regen GEN...
 *                                                     run those keyed generators (`gen` paths), keep what they
 *                                                     write, and record their keys in tools/generated_keys.tsv
 *     bun tools/typescript/src/generated.ts --keys GEN...
 *                                                     rerun those keyed generators and record the key of each
 *                                                     whose output is current, leaving the files as they were
 *     bun tools/typescript/src/generated.ts --fix [--keyed] [--amend] [FILE...]
 *                                                     after a merge or a rebase (#3390): in order, rerun each
 *                                                     unkeyed generator and keep what it writes; a keyed one whose key
 *                                                     is stale is rerun with `--keyed`, else named with the
 *                                                     `--regen` command. FILEs limit it to the generators that
 *                                                     write them; `--amend` stages what changed and amends HEAD
 *                                                     (for `git rebase --exec`). Exit 1 while anything is stale
 *     bun tools/typescript/src/generated.ts --driver BASE OURS THEIRS [PATH]
 *                                                     git's merge driver for the files `.gitattributes` marks
 *                                                     `merge=generated`: keeps ours and never conflicts; the
 *                                                     keys file is merged by rows (`mergeKeys`)
 *
 * **Generated files are never merged by lines (#3390).** Two layers that each change a generator's input
 * (a prelude block, a builtins row) both change its outputs, and git's conflict in those outputs was
 * resolved by hand about twenty times in a week (#3390's measurement). `.gitattributes` gives every output
 * a generator here can rerun, and the keys file, `merge=generated` (`mergedAsGenerated` lists them; a test
 * keeps the two equal). The driver, which `rowmerge.ts --install` sets in a clone, keeps one side, so the
 * merge, rebase or cherry-pick goes on; the output is then stale, which `--check` (a static presubmit step)
 * fails, and `--fix` reruns the generator on the merged inputs. To rebase a stack:
 *
 *     git rebase origin/main --exec 'bun tools/typescript/src/generated.ts --fix --amend'
 *
 * A keyed generator (`keyed`: the slow Julia ones, base_methods.jl's about 11 minutes, #2330) is never
 * rerun by `--check` (#2774): its key must match the one recorded in tools/generated_keys.tsv, and a
 * stale one fails with the `--regen` command that fixes it. The key (`keyOf`) hashes everything its
 * output is a function of: the scripts it loads (`juliaClosure`) and `crate_dirs.ts`, its command's
 * words, its `inputs`, the reference Julia's version and commit, the whole of Base's source under that
 * install, and the checked-in outputs' own bytes. So an edit to any of them, a hand-edited output or a
 * new row of eval's builtins.tsv (ops.rt is base_methods.jl's input) included, fails the check until the
 * generator is rerun and its key recorded. (Before #2774 a fresh presubmit reran the keyed generators
 * instead of comparing their keys, so a stale key passed it and then failed every later branch's check.)
 * `--keys` with no generator named is refused: naming them is what keeps the slow ones from running.
 *
 * Every Julia process runs under the machine's memory cap, `tools/shell/probe.sh --mem 1G` (#2774): a
 * generator that needs Julia, and a TypeScript one that starts Julia, runs inside it whole.
 *
 * Every generator writes its files in place, so the check saves each output's bytes, reruns the
 * generator, compares, and always writes the saved bytes back: the working tree is left as it was,
 * clean or not. A generator that needs Julia runs only under the reference Julia
 * (tools/reference_julia); one that is not a pure function of the sources is listed, not run.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { Key, juliaClosure, tsClosure } from "../lib/reuse.ts";
import { AUDIT, SCRIPT as AUDIT_SCRIPT } from "./builtins_audit.ts";
import { OUTPUTS as builtinsOutputs, TABLE as BUILTINS_TABLE } from "./builtins_table.ts";
import { files as ruleFiles } from "./rules.ts";
import { FILES, SOURCE_DIR, SYS_DIR } from "./prelude.ts";
import { TRIG_KERNELS } from "./prelude_trig.ts";
import { byCodePoint, findJulia, haveReferenceJulia, juliaCommand, referenceJulia, ROOT, walk } from "../lib/toolkit.ts";

/**
 * A generator, how to run it, and its outputs; `needs` is null, "julia" (the reference Julia), or a
 * reason it can't be rerun as a check. A keyed generator written in TypeScript names in `inputs` the files
 * it reads besides its own imports (its Julia script, a table), which its key hashes too, and in `facts` what it takes
 * from files that change more often than that does. `builds` is a Bazel target that must be built first, and
 * `first` the generators after this one whose outputs that build reads: after a merge these come from both sides and may
 * not fit together, so they are made once from what there is, then again from what this one writes. One that `grows`
 * writes what Verne can do so far: its key says that its inputs are the same, not that a rerun would write the same, so
 * `--rerun-keyed` leaves it out and `renew.ts --grow` asks it again.
 */
export type Generator = { gen: string; command: string[] | null; outputs: string[]; needs: string | null; keyed?: boolean; inputs?: string[]; facts?: () => string; builds?: string; first?: string[]; grows?: boolean };

/** The types that the crates' sources name, as prelude_methods.jl finds them there (its `VERNE_TYPES`). */
function typeNames(): string {
  const names = new Set<string>();
  for (const c of ["base", "types", "dispatch", "eval", "lower"]) {
    for (const f of walk(join(ROOT, cratePath(c), "src"), ".rt")) {
      for (const m of readFileSync(f, "utf8").matchAll(/b"(?:[A-Za-z]+\.)*([A-Za-z_]\w*)(?:\{[^"]*)?"/g)) names.add(m[1]!);
    }
  }
  return [...names].sort(byCodePoint).join("\n");
}

/** The generators, each after those whose outputs it reads. */
export function generators(): Generator[] {
  const lexer = cratePath("lexer");
  const syntax = cratePath("syntax");
  const julia = (script: string) => juliaCommand(script);
  const pinned = (dir: string) => readdirSync(join(ROOT, dir)).sort().map((f) => `${dir}/${f}`);
  const baseFiles = pinned(SOURCE_DIR);
  const handPinned = [...baseFiles, ...pinned(SYS_DIR), TRIG_KERNELS];
  return [
    {
      gen: "tools/typescript/src/kinds.ts",
      command: ["bun", "tools/typescript/src/kinds.ts"],
      outputs: [`${lexer}/src/kinds.rt`, `${lexer}/specs/Kinds.antt`, `${lexer}/lemmas/Kinds.antt`, `${lexer}/proofs/Kinds.antt`],
      needs: null,
    },
    {
      gen: `${syntax}/matchers/names.py`,
      command: ["python3", `${syntax}/matchers/names.py`],
      outputs: [`${lexer}/src/names.rt`, `${syntax}/matchers/src/names.rt`],
      needs: null,
    },
    {
      gen: "tools/typescript/src/classes.ts",
      command: ["bun", "tools/typescript/src/classes.ts"],
      outputs: [`${syntax}/specs/Classes.antt`, `${syntax}/src/classes.rt`, `${syntax}/lemmas/Classes.antt`],
      needs: "julia",
    },
    {
      gen: "tools/julia/unicode_tables.jl",
      command: julia("tools/julia/unicode_tables.jl"),
      outputs: [
        `${lexer}/specs/Unicode.antt`,
        `${lexer}/src/unicode.rt`,
        `${lexer}/proofs/UnicodeTables.antt`,
        `${cratePath("unicode")}/proofs/Tables.antt`,
        `${cratePath("unicode")}/src/grapheme_table.rt`,
        `${cratePath("unicode")}/specs/GraphemeTable.antt`,
        `${cratePath("unicode")}/src/grapheme_samples.rt`,
        `${cratePath("unicode")}/src/bidi_samples.rt`,
        `${cratePath("unicode")}/src/category.rt`,
        `${cratePath("unicode")}/specs/Category.antt`,
        `${cratePath("unicode")}/src/width.rt`,
        `${cratePath("unicode")}/specs/Width.antt`,
        `${cratePath("unicode")}/src/case_table.rt`,
        `${cratePath("unicode")}/specs/CaseTable.antt`,
      ],
      needs: "julia",
      keyed: true,
    },
    {
      gen: "tools/julia/nfc_tables.jl",
      command: julia("tools/julia/nfc_tables.jl"),
      outputs: [`${cratePath("normalize")}/src/tables.rt`, `${cratePath("normalize")}/src/samples.rt`],
      needs: "julia",
      keyed: true,
    },
    {
      gen: "tools/julia/base_names.jl",
      command: julia("tools/julia/base_names.jl"),
      outputs: [`${cratePath("eval")}/src/base_names.rt`, `${cratePath("eval")}/specs/BaseNames.antt`],
      needs: "julia",
      keyed: true,
    },
    {
      gen: "tools/julia/sys_names.jl",
      command: julia("tools/julia/sys_names.jl"),
      outputs: [`${cratePath("eval")}/src/sys_names.rt`],
      needs: "julia",
      keyed: true,
    },
    {
      gen: "tools/julia/own_text.jl",
      command: julia("tools/julia/own_text.jl"),
      outputs: [`${cratePath("eval")}/src/own_text.rt`, `${cratePath("eval")}/specs/OwnText.antt`],
      needs: "julia",
      keyed: true,
    },
    {
      gen: "tools/typescript/src/builtins_table.ts",
      command: [process.execPath, "tools/typescript/src/builtins_table.ts"],
      outputs: builtinsOutputs,
      needs: null,
    },
    {
      gen: "tools/julia/builtin_types.jl",
      command: julia("tools/julia/builtin_types.jl"),
      outputs: [`${cratePath("types")}/src/builtins.rt`],
      needs: "julia",
    },
    {
      gen: "tools/julia/build_ids.jl",
      command: julia("tools/julia/build_ids.jl"),
      outputs: [`${cratePath("types")}/src/build_ids.rt`],
      needs: "julia",
    },
    {
      gen: "tools/typescript/src/families.ts",
      command: ["bun", "tools/typescript/src/families.ts"],
      outputs: ["LAWS.md", "lemmas/FamilyBits.antt", "lemmas/FamilyBools.antt", "lemmas/FamilyCasts.antt", "lemmas/FamilyChars.antt", "lemmas/FamilyMissing.antt", "lemmas/FamilyNames.antt", "lemmas/FamilyOrders.antt", "lemmas/FamilyTypes.antt", "lemmas/FamilyZeros.antt", "lemmas/Operators.antt", "lemmas/ProgramBools.antt", "lemmas/ProgramChars.antt", "lemmas/ProgramMissing.antt", "lemmas/ProgramOrders.antt", "lemmas/Warm.antt"].map((f) => `${cratePath("prelude_laws")}/${f}`),
      needs: null,
    },
    {
      gen: "tools/typescript/src/rules.ts",
      command: ["bun", "tools/typescript/src/rules.ts"],
      outputs: [...ruleFiles().keys()],
      needs: null,
    },
    {
      gen: "tools/julia/base_methods.jl",
      command: julia("tools/julia/base_methods.jl"),
      outputs: [`${cratePath("eval")}/src/base_methods.rt`, `${cratePath("eval")}/specs/BaseMethods.antt`],
      needs: "julia",
      keyed: true,
      // It reads each operator's code by its key from ops.rt, so a renumbering reruns it (#2730).
      inputs: [`${cratePath("eval")}/src/ops.rt`],
    },
    {
      // Base's whole files (#4424): the statements that Verne takes, which the driver says.
      gen: "tools/typescript/src/base_files.ts",
      command: ["bun", "tools/typescript/src/base_files.ts", "--write"],
      outputs: [FILES],
      needs: "julia",
      keyed: true,
      builds: `//${cratePath("lower")}/driver:lower_driver_unproved`,
      first: ["tools/typescript/src/prelude.ts", "tools/julia/prelude_methods.jl", "tools/julia/apart_names.jl"],
      grows: true,
      inputs: [...handPinned, "tools/julia/base_statements.jl", "tools/julia/base_loops.jl"],
    },
    {
      gen: "tools/typescript/src/prelude.ts",
      command: ["bun", "tools/typescript/src/prelude.ts"],
      outputs: ["crates/verne/lower/src/prelude_text.rt", "crates/verne/lower/specs/PreludeText.antt", "crates/verne/lower/proofs/PreludeText.antt", "crates/verne/cli/src/prelude_pins.rt"],
      needs: null,
    },
    {
      gen: "tools/julia/prelude_methods.jl",
      command: julia("tools/julia/prelude_methods.jl"),
      outputs: [`${cratePath("eval")}/src/prelude_methods.rt`, `${cratePath("eval")}/specs/PreludeMethods.antt`],
      needs: "julia",
      keyed: true,
      // It reads the prelude's pins (#3298), so a new pinned block reruns it, and the types that the crates name.
      inputs: [...baseFiles, FILES, `${cratePath("types")}/src/builtins.rt`],
      facts: typeNames,
    },
    {
      gen: "tools/julia/apart_names.jl",
      command: julia("tools/julia/apart_names.jl"),
      outputs: [`${cratePath("eval")}/src/apart_names.rt`, `${cratePath("eval")}/specs/ApartNames.antt`],
      needs: "julia",
      keyed: true,
      inputs: [FILES],
    },
    {
      gen: "tools/typescript/src/builtins_audit.ts",
      command: [process.execPath, "tools/typescript/src/builtins_audit.ts"],
      outputs: [AUDIT],
      needs: "julia",
      keyed: true,
      inputs: [AUDIT_SCRIPT, BUILTINS_TABLE],
    },
    {
      // It writes nothing: its key says which text of the prelude ran last, so it stands after all that the build reads.
      gen: PRELUDE_RUNS,
      command: ["bun", PRELUDE_RUNS],
      outputs: [],
      needs: null,
      keyed: true,
      inputs: [`${cratePath("lower")}/src/prelude_text.rt`],
    },
    {
      gen: "tools/typescript/src/answer_unfolded.ts",
      command: null,
      outputs: [`${lexer}/proofs/LexerUnfolded.antt`, `${lexer}/proofs/LiteralsUnfolded.antt`, `${lexer}/proofs/OpsUnfolded.antt`],
      needs: "answers the goals `lexer.dev` reports open, so a rerun needs the three files emptied and a Bazel run",
    },
    {
      gen: "tools/typescript/src/inventory.ts",
      command: null,
      outputs: ["docs/design/inventory-coverage.json"],
      needs: "a measurement: the Julia checkout, the built drivers and an hour or more of lowering (`inventory.ts all base stdlib`, then `coverage base stdlib`)",
    },
  ];
}

/** The check that the prelude runs as a whole. */
export const PRELUDE_RUNS = "tools/typescript/src/prelude_runs.ts";

const read = (path: string) => (existsSync(path) ? readFileSync(path) : null);

/** The recorded keys (`keyOf`), by generator. */
export const KEYS = "tools/generated_keys.tsv";

export function readKeys(path: string = join(ROOT, KEYS)): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(path)) return out;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const [gen, key] = line.split("\t");
    if (gen && key && !gen.startsWith("#")) out.set(gen, key);
  }
  return out;
}

export function writeKeys(keys: Map<string, string>, path: string = join(ROOT, KEYS)): void {
  const rows = [...keys].sort((a, b) => byCodePoint(a[0], b[0])).map(([g, k]) => `${g}\t${k}`);
  writeFileSync(path, ["# generator<TAB>key: written by `bun tools/typescript/src/generated.ts --keys` (see its header)", ...rows, ""].join("\n"));
}

/**
 * The reference Julia's identity, the same on every machine (its version and commit), and the
 * directory of Base's source under its install; null if it doesn't run.
 */
export function juliaBase(julia: string = findJulia()): { id: string; base: string } | null {
  const out = spawnSync(julia, ["--startup-file=no", "-e",
    'print(VERSION, " ", Base.GIT_VERSION_INFO.commit, "\\n", normpath(joinpath(Sys.BINDIR, Base.DATAROOTDIR, "julia", "base")))'],
  { cwd: ROOT, encoding: "utf8", timeout: 120_000 });
  if (out.error !== undefined || out.status !== 0) return null;
  const [id = "", base = ""] = out.stdout.split("\n");
  return id && base && existsSync(base) ? { id, base } : null;
}

/** A keyed generator's key: everything its outputs are a function of (the header says what). Julia is in it if it needs Julia. */
export function keyOf(g: Generator, julia: { id: string; base: string } | null): string {
  const scripts = g.gen.endsWith(".ts") ? tsClosure(g.gen) : juliaClosure([g.gen]);
  const key = new Key()
    .files("scripts", [...scripts, ...tsClosure("tools/typescript/src/crate_dirs.ts")])
    .text("command", (g.command ?? []).slice(1).join("\0"))  // the words after the binary's machine path
    .files("outputs", g.outputs);
  if (g.needs === "julia") {
    if (julia === null) throw new Error(`${g.gen}: no key without the reference Julia`);
    key.text("julia", julia.id).tree("base", julia.base);
  }
  // Only a generator that names inputs hashes them, so the keys recorded before `inputs` stay as they were.
  if (g.inputs?.length) key.files("inputs", g.inputs);
  if (g.facts) key.text("facts", g.facts());
  return key.digest();
}

/**
 * Reruns one generator in `root`: the outputs that differ from what was there, or the last line of its
 * error if it failed. The files are restored either way.
 */
export function checkOne(command: string[], outputs: string[], root: string = ROOT): { differ: string[] | null; err: string[] | null } {
  const saved = new Map(outputs.map((o) => [o, read(join(root, o))]));
  try {
    const [cmd = "", ...args] = command;
    const run = spawnSync(cmd, args, { cwd: root, encoding: "utf8" });
    if (run.error) throw run.error;
    if (run.status !== 0) {
      const stderr = (run.stderr ?? "").trim();
      return { differ: null, err: stderr ? stderr.split(/\r\n|[\n\r]/).slice(-1) : ["failed"] };
    }
    const differ = outputs.filter((o) => {
      const now = read(join(root, o));
      const was = saved.get(o) ?? null;
      return now === null || was === null ? now !== was : !now.equals(was);
    });
    return { differ, err: null };
  } finally {
    for (const [o, data] of saved) {
      if (data === null) rmSync(join(root, o), { force: true });
      else writeFileSync(join(root, o), data);
    }
  }
}

/** The memory cap every Julia process runs under on this machine (#2774; tools/shell/probe.sh). */
export const JULIA_MEM = "1G";

/** `command` under the cap when its generator needs Julia (a TypeScript one's Julia child is inside it too). */
export function capped(g: Pick<Generator, "needs">, command: string[]): string[] {
  return g.needs === "julia" ? ["tools/shell/probe.sh", "--mem", JULIA_MEM, ...command] : command;
}

/** Runs one generator, what it `builds` first (outside the cap, which would hold Bazel's server): null, or why it failed. */
function run(g: Generator, out: "pipe" | "inherit"): string | null {
  const steps = [...(g.builds ? [["bazel", "build", "--norun_validations", g.builds]] : []), capped(g, g.command!)];
  for (const [cmd = "", ...args] of steps) {
    const done = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", out, out], maxBuffer: 1 << 28 });
    if (done.error !== undefined || done.status !== 0) return (done.stderr ?? "").trim().split("\n").slice(-1)[0] || String(done.status ?? done.error);
  }
  return null;
}

/** The command that reruns stale keyed generators and records their keys, as `--check` prints it. */
export const regenCommand = (gens: string[]) => `bun tools/typescript/src/generated.ts --regen ${gens.join(" ")}`;

const USAGE = "usage: generated.ts [--check [--rerun-keyed] | --regen GEN... | --keys GEN... | --fix [--keyed] [--amend] [FILE...] | --driver BASE OURS THEIRS [PATH]]";

/**
 * The files `.gitattributes` gives `merge=generated` (#3390): the outputs of every generator with a command,
 * which `--fix` can rerun, and the keys file. Sorted.
 */
export function mergedAsGenerated(gens: Generator[] = generators()): string[] {
  return [...new Set([...gens.filter((g) => g.command !== null).flatMap((g) => g.outputs), KEYS])].sort(byCodePoint);
}

/**
 * The merge of the keys file, by rows: a key that one side changed is that side's, and one that both changed differently
 * goes, as its generator has to be rerun on the merged inputs. (A key is never believed: it has to equal `keyOf`, so a
 * wrong row here costs a rerun and no more.)
 */
export function mergeKeys(base: Map<string, string>, ours: Map<string, string>, theirs: Map<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  for (const gen of new Set([...ours.keys(), ...theirs.keys()])) {
    const [b, o, t] = [base.get(gen), ours.get(gen), theirs.get(gen)];
    const key = o === t || t === b ? o : o === b ? t : undefined;
    if (key !== undefined) out.set(gen, key);
  }
  return out;
}

/** The generators `--fix` reruns: those that write one of `files`, or every one when none is named. */
export function owning(gens: Generator[], files: string[]): Generator[] {
  return files.length === 0 ? gens : gens.filter((g) => g.outputs.some((o) => files.includes(o)) || (files.includes(KEYS) && g.keyed === true));
}

export function main(argv: string[]): number {
  if (argv[0] === "--driver") {
    if (argv.length < 4) {
      console.error(USAGE);
      return 2;
    }
    // Ours (`%A`) is the merge's result as it stands: keep it, and say what to run (#3390).
    if (argv[4] === KEYS) writeKeys(mergeKeys(readKeys(argv[1]), readKeys(argv[2]), readKeys(argv[3])), argv[2]);
    console.error(`generated.ts: ${argv[4] ?? argv[2]}: kept one side of the merge; rerun its generator: bun tools/typescript/src/renew.ts`);
    return 0;
  }
  let mode: "list" | "check" | "keys" | "regen" | "fix" = "list";
  let rerunKeyed = false;
  let keyedToo = false;
  let amend = false;
  const only: string[] = [];
  for (const a of argv) {
    if (a === "--check") mode = "check";
    else if (a === "--keys") mode = "keys";
    else if (a === "--regen") mode = "regen";
    else if (a === "--fix") mode = "fix";
    else if (a === "--rerun-keyed") rerunKeyed = true;
    else if (a === "--keyed" && mode === "fix") keyedToo = true;
    else if (a === "--amend" && mode === "fix") amend = true;
    else if (a === "-h" || a === "--help") {
      console.log(USAGE);
      return 0;
    } else if ((mode === "keys" || mode === "regen" || mode === "fix") && !a.startsWith("-")) only.push(a);
    else {
      console.error(`${USAGE}\ngenerated.ts: error: unrecognized arguments: ${a}`);
      return 2;
    }
  }
  if (rerunKeyed && mode !== "check") {
    console.error(`${USAGE}\ngenerated.ts: error: --rerun-keyed goes with --check`);
    return 2;
  }
  if (mode === "fix") return fix(only, keyedToo, amend);
  const keyed = generators().filter((g) => g.keyed).map((g) => g.gen);
  if (mode === "keys" || mode === "regen") {
    if (only.length === 0) {
      // Naming them is what keeps the slow ones from running by accident (#2774).
      console.error(`generated.ts --${mode}: name the generators, from: ${keyed.join(" ")}`);
      return 2;
    }
    const unknown = only.filter((g) => !keyed.includes(g));
    if (unknown.length > 0) {
      console.error(`generated.ts --${mode}: not a keyed generator: ${unknown.join(", ")}`);
      return 2;
    }
    return mode === "keys" ? recordKeys(only) : regen(only);
  }
  if (mode === "list") {
    for (const { gen, outputs, needs } of generators()) console.log(`${gen}: ${outputs.join(", ")}` + (needs ? ` (needs ${needs})` : ""));
    return 0;
  }
  const haveJulia = haveReferenceJulia();
  const julia = haveJulia ? juliaBase() : null;
  const keys = readKeys();
  let bad = 0;
  const stale: string[] = [];
  for (const g of generators()) {
    const { gen, command, outputs, needs } = g;
    if ((needs !== null && needs !== "julia") || command === null) {
      console.log(`${gen}: not rerun (${needs})`);
      continue;
    }
    if (needs === "julia" && !haveJulia) {
      console.log(`${gen}: skipped, since julia ${referenceJulia()} isn't on the path`);
      continue;
    }
    if (g.keyed) {
      if (needs === "julia" && julia === null) {
        console.log(`${gen}: its key can't be computed, since the reference Julia doesn't say its version and Base's directory`);
        bad += 1;
        continue;
      }
      if (keys.get(gen) !== keyOf(g, julia)) {
        console.log(`${gen}: its key in ${KEYS} is stale: its scripts, inputs or outputs, or the reference Julia, changed`);
        stale.push(gen);
        bad += 1;
        continue;
      }
      if (!rerunKeyed || g.grows) {
        console.log(`${gen}: current (its inputs and outputs match its recorded key: not rerun)`);
        continue;
      }
    }
    const { differ, err } = checkOne(capped(g, command), outputs);
    if (err) {
      console.log(`${gen}: the generator failed: ${err.join(" ")}`);
      bad += 1;
    } else if (differ?.length) {
      console.log(`${gen}: differs from its generator: ${differ.join(", ")}`);
      bad += 1;
    } else console.log(`${gen}: current`);
  }
  if (stale.length > 0) {
    console.log(`\nNo generator was run for a stale key. \`bun tools/typescript/src/renew.ts\` renews whatever is stale, in order; or rerun ${stale.length === 1 ? "it" : "them"} (each under probe.sh --mem ${JULIA_MEM}), keep the output and record the key${stale.length === 1 ? "" : "s"}:`);
    console.log(`  ${regenCommand(stale)}`);
  }
  return bad ? 1 : 0;
}

/** `--keys`: reruns each keyed generator of `only` and records the key of each whose output is current. */
function recordKeys(only: string[]): number {
  const julia = haveReferenceJulia() ? juliaBase() : null;
  if (!julia) {
    console.error(`generated.ts --keys: needs julia ${referenceJulia()}`);
    return 1;
  }
  const keys = readKeys();
  let bad = 0;
  for (const g of generators()) {
    if (!g.keyed || g.command === null || !only.includes(g.gen)) continue;
    const key = keyOf(g, julia);
    const { differ, err } = checkOne(capped(g, g.command), g.outputs);
    if (err || differ?.length) {
      console.log(`${g.gen}: not current (${err ? err.join(" ") : differ?.join(", ")}): its key is left as it was; \`--regen\` writes its output`);
      bad += 1;
    } else {
      console.log(`${g.gen}: ${keys.get(g.gen) === key ? "key unchanged" : "key recorded"}`);
      keys.set(g.gen, key);
    }
  }
  writeKeys(keys);
  return bad ? 1 : 0;
}

/** `--regen`: runs each keyed generator of `only` under the cap, keeps what it writes, and records its key. */
function regen(only: string[]): number {
  const julia = haveReferenceJulia() ? juliaBase() : null;
  if (!julia) {
    console.error(`generated.ts --regen: needs julia ${referenceJulia()}`);
    return 1;
  }
  const keys = readKeys();
  let bad = 0;
  for (const g of generators()) {
    if (!g.keyed || g.command === null || !only.includes(g.gen)) continue;
    const before = keys.get(g.gen);
    console.log(`${g.gen}: running ${capped(g, g.command).join(" ")}`);
    const why = run(g, "inherit");
    if (why !== null) {
      console.log(`${g.gen}: the generator failed (status ${why}): its key is left as it was`);
      bad += 1;
      continue;
    }
    const key = keyOf(g, julia);
    keys.set(g.gen, key);
    console.log(`${g.gen}: ${before === key ? "key unchanged" : "key recorded"}`);
  }
  writeKeys(keys);
  return bad ? 1 : 0;
}

/**
 * `--fix` (#3390), and what `renew.ts` does: every generator of `files` (all, when none is named) in the order of
 * `generators()`, where each stands after those whose outputs it reads (ops.rt is base_methods.jl's, files.jl
 * prelude.ts's, both prelude_methods.jl's). An unkeyed one is rerun, and what it writes is kept. A keyed one whose key is
 * stale is rerun with `keyedToo` (`--regen`'s run, key recorded), else named with the command that does it. With
 * `amend`, what changed is staged and HEAD amended. Exit 1 while a generator failed or a key is left stale; one that
 * fails stops those after it, which would read what it left.
 */
export function fix(files: string[], keyedToo: boolean, amend: boolean, again: string[] = []): number {
  const unknown = files.filter((f) => !mergedAsGenerated().includes(f));
  if (unknown.length > 0) {
    console.error(`generated.ts --fix: not a generated file: ${unknown.join(", ")}`);
    return 2;
  }
  const gens = owning(generators(), files).filter((g) => g.command !== null);
  const haveJulia = haveReferenceJulia();
  const julia = haveJulia ? juliaBase() : null;
  const changed = new Set<string>();
  const stale: string[] = [];
  let bad = 0;
  /** One generator's turn: false when it failed, which stops the rest. */
  const turn = (g: Generator): boolean => {
    if (g.needs === "julia" && (!haveJulia || (g.keyed && julia === null))) {
      console.log(`${g.gen}: not rerun, since julia ${referenceJulia()} isn't on the path`);
      bad += 1;
      return true;
    }
    if (g.keyed && !again.includes(g.gen) && readKeys().get(g.gen) === keyOf(g, julia)) {
      console.log(`${g.gen}: current (by its key)`);
      return true;
    }
    if (g.keyed && !keyedToo) {
      stale.push(g.gen);
      return true;
    }
    for (const f of g.first ?? []) if (!turn(generators().find((x) => x.gen === f)!)) return false;
    const saved = new Map(g.outputs.map((o) => [o, read(join(ROOT, o))]));
    const why = run(g, "pipe");
    if (why !== null) {
      for (const [o, data] of saved) if (data !== null) writeFileSync(join(ROOT, o), data);
      console.log(`${g.gen}: the generator failed (${why}): its outputs are left as they were, and those after it aren't run`);
      bad += 1;
      return false;
    }
    const differ = g.outputs.filter((o) => {
      const now = read(join(ROOT, o));
      const was = saved.get(o) ?? null;
      return now === null || was === null ? now !== was : !now.equals(was);
    });
    for (const o of differ) changed.add(o);
    if (g.keyed) {
      const keys = readKeys();
      const key = keyOf(g, julia);
      if (keys.get(g.gen) !== key) changed.add(KEYS);
      keys.set(g.gen, key);
      writeKeys(keys);
    }
    console.log(differ.length > 0 ? `${g.gen}: rewrote ${differ.join(", ")}` : `${g.gen}: ${g.outputs.length === 0 ? "the prelude runs as a whole" : g.keyed ? "rerun, and its output is the same" : "current"}`);
    return true;
  };
  for (const g of gens) if (!turn(g)) break;
  if (stale.length > 0) {
    console.log(`a keyed generator's key is stale; rerun with --keyed, or: ${regenCommand(stale)}`);
    bad += 1;
  }
  if (amend && changed.size > 0) {
    const add = spawnSync("git", ["add", "--", ...changed], { cwd: ROOT, stdio: "inherit" });
    const commit = add.status === 0 ? spawnSync("git", ["-c", "core.editor=true", "commit", "-q", "--amend", "--no-edit"], { cwd: ROOT, stdio: "inherit" }) : add;
    if (commit.status !== 0) {
      console.log("generated.ts --fix: staging or amending failed");
      bad += 1;
    } else console.log(`generated.ts --fix: amended HEAD with ${changed.size} rewritten file(s)`);
  }
  return bad ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

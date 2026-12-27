#!/usr/bin/env bun
/**
 * The generated files, and a check that each matches its generator (#141; ported from
 * `tools/python/generated.py`, #829).
 *
 *     bun tools/typescript/src/generated.ts           list each generator, its outputs, and what it needs
 *     bun tools/typescript/src/generated.ts --check   rerun each generator that can run here, and report any
 *                                                     output that differs from the checked-in file
 *     bun tools/typescript/src/generated.ts --keys    rerun the keyed generators and record the key of each
 *                                                     whose output is current, in tools/generated_keys.tsv
 *     bun tools/typescript/src/generated.ts --keys GEN...
 *                                                     the same for those generators alone (`gen` paths), so
 *                                                     that a new one's key costs no rerun of the slow ones
 *
 * A keyed generator (`keyed`: the slow Julia ones, base_methods.jl's about 13 CPU-minutes, #2330) isn't
 * rerun by `--check` while its key matches the one recorded in tools/generated_keys.tsv. The key
 * (`keyOf`) hashes everything its output is a function of: the scripts it loads (`juliaClosure`) and
 * `crate_dirs.ts`, its command's words, the reference Julia's version and commit, the whole of Base's
 * source under that install, and the checked-in outputs' own bytes. So an edit to any of them, a
 * hand-edited output included, reruns it and a stale output still fails; a current output under a
 * changed key fails too, until `--keys` records the new one, so the saving isn't lost silently.
 * `PRESUBMIT_FRESH=1` reruns every generator, keys or not (as `lib/reuse.ts`).
 *
 * Every generator writes its files in place, so the check saves each output's bytes, reruns the
 * generator, compares, and always writes the saved bytes back: the working tree is left as it was,
 * clean or not. A generator that needs Julia runs only under the reference Julia
 * (tools/reference_julia); one that is not a pure function of the sources is listed, not run.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { Key, juliaClosure, tsClosure } from "../lib/reuse.ts";
import { AUDIT, SCRIPT as AUDIT_SCRIPT } from "./builtins_audit.ts";
import { OUTPUTS as builtinsOutputs, TABLE as BUILTINS_TABLE } from "./builtins_table.ts";
import { files as ruleFiles } from "./rules.ts";
import { byCodePoint, findJulia, haveReferenceJulia, juliaCommand, referenceJulia, ROOT } from "../lib/toolkit.ts";

/**
 * A generator, how to run it, and its outputs; `needs` is null, "julia" (the reference Julia), or a
 * reason it can't be rerun as a check. A keyed generator written in TypeScript names in `inputs` the files
 * it reads besides its own imports (its Julia script, a table), which its key hashes too.
 */
export type Generator = { gen: string; command: string[] | null; outputs: string[]; needs: string | null; keyed?: boolean; inputs?: string[] };

export function generators(): Generator[] {
  const lexer = cratePath("lexer");
  const syntax = cratePath("syntax");
  const julia = (script: string) => juliaCommand(script);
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
      gen: "tools/julia/base_names.jl",
      command: julia("tools/julia/base_names.jl"),
      outputs: [`${cratePath("eval")}/src/base_names.rt`, `${cratePath("eval")}/specs/BaseNames.antt`],
      needs: "julia",
      keyed: true,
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
      gen: "tools/julia/nfc_tables.jl",
      command: julia("tools/julia/nfc_tables.jl"),
      outputs: [`${cratePath("normalize")}/src/tables.rt`, `${cratePath("normalize")}/src/samples.rt`],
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
      gen: "tools/typescript/src/builtins_audit.ts",
      command: [process.execPath, "tools/typescript/src/builtins_audit.ts"],
      outputs: [AUDIT],
      needs: "julia",
      keyed: true,
      inputs: [AUDIT_SCRIPT, BUILTINS_TABLE],
    },
    {
      gen: "tools/typescript/src/prelude.ts",
      command: ["bun", "tools/typescript/src/prelude.ts"],
      outputs: ["crates/verne/lower/src/prelude_text.rt", "crates/verne/cli/src/prelude_pins.rt"],
      needs: null,
    },
    {
      gen: "tools/typescript/src/rules.ts",
      command: ["bun", "tools/typescript/src/rules.ts"],
      outputs: [...ruleFiles().keys()],
      needs: null,
    },
    {
      gen: "tools/typescript/src/answer_unfolded.ts",
      command: null,
      outputs: [`${lexer}/proofs/LexerUnfolded.antt`, `${lexer}/proofs/LiteralsUnfolded.antt`, `${lexer}/proofs/OpsUnfolded.antt`],
      needs: "answers the goals `lexer.dev` reports open, so a rerun needs the three files emptied and a Bazel run",
    },
    {
      gen: "tools/python/inventory.py",
      command: null,
      outputs: ["docs/design/inventory-coverage.json"],
      needs: "a measurement: the Julia checkout, the built drivers and an hour or more of lowering (`inventory.py all base stdlib`, then `coverage base stdlib`)",
    },
  ];
}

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

/** A keyed generator's key: everything its outputs are a function of (the header says what). */
export function keyOf(g: Generator, julia: { id: string; base: string }): string {
  const scripts = g.gen.endsWith(".ts") ? tsClosure(g.gen) : juliaClosure([g.gen]);
  const key = new Key()
    .files("scripts", [...scripts, ...tsClosure("tools/typescript/src/crate_dirs.ts")])
    .text("command", (g.command ?? []).slice(1).join("\0"))  // the words after the binary's machine path
    .text("julia", julia.id)
    .tree("base", julia.base)
    .files("outputs", g.outputs);
  // Only a generator that names inputs hashes them, so the keys recorded before `inputs` stay as they were.
  return (g.inputs?.length ? key.files("inputs", g.inputs) : key).digest();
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

export function main(argv: string[]): number {
  let check = false;
  let record = false;
  const only: string[] = [];
  for (const a of argv) {
    if (a === "--check") check = true;
    else if (a === "--keys") record = true;
    else if (a === "-h" || a === "--help") {
      console.log("usage: generated.ts [--check | --keys [GEN...]]");
      return 0;
    } else if (record && !a.startsWith("-")) only.push(a);
    else {
      console.error(`usage: generated.ts [--check | --keys [GEN...]]\ngenerated.ts: error: unrecognized arguments: ${a}`);
      return 2;
    }
  }
  if (record) {
    const known = new Set(generators().filter((g) => g.keyed).map((g) => g.gen));
    const unknown = only.filter((g) => !known.has(g));
    if (unknown.length > 0) {
      console.error(`generated.ts --keys: not a keyed generator: ${unknown.join(", ")}`);
      return 2;
    }
    return recordKeys(only);
  }
  if (!check) {
    for (const { gen, outputs, needs } of generators()) console.log(`${gen}: ${outputs.join(", ")}` + (needs ? ` (needs ${needs})` : ""));
    return 0;
  }
  const haveJulia = haveReferenceJulia();
  const fresh = process.env.PRESUBMIT_FRESH === "1";
  const julia = haveJulia && !fresh ? juliaBase() : null;
  const keys = readKeys();
  let bad = 0;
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
    const key = g.keyed && julia ? keyOf(g, julia) : null;
    if (key !== null && keys.get(gen) === key) {
      console.log(`${gen}: current (its inputs and outputs match its recorded key: not rerun)`);
      continue;
    }
    const { differ, err } = checkOne(command, outputs);
    if (err) {
      console.log(`${gen}: the generator failed: ${err.join(" ")}`);
      bad += 1;
    } else if (differ?.length) {
      console.log(`${gen}: differs from its generator: ${differ.join(", ")}`);
      bad += 1;
    } else if (key !== null) {
      console.log(`${gen}: current, but its key in ${KEYS} is out of date: run \`bun tools/typescript/src/generated.ts --keys\` and commit it`);
      bad += 1;
    } else console.log(`${gen}: current`);
  }
  return bad ? 1 : 0;
}

/** `--keys`: reruns each keyed generator (those of `only`, if any) and records the key of each whose output is current. */
function recordKeys(only: string[] = []): number {
  const julia = haveReferenceJulia() ? juliaBase() : null;
  if (!julia) {
    console.error(`generated.ts --keys: needs julia ${referenceJulia()}`);
    return 1;
  }
  const keys = readKeys();
  let bad = 0;
  for (const g of generators()) {
    if (!g.keyed || g.command === null || (only.length > 0 && !only.includes(g.gen))) continue;
    const key = keyOf(g, julia);
    const { differ, err } = checkOne(g.command, g.outputs);
    if (err || differ?.length) {
      console.log(`${g.gen}: not current (${err ? err.join(" ") : differ?.join(", ")}): its key is left as it was`);
      bad += 1;
    } else {
      console.log(`${g.gen}: ${keys.get(g.gen) === key ? "key unchanged" : "key recorded"}`);
      keys.set(g.gen, key);
    }
  }
  writeKeys(keys);
  return bad ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

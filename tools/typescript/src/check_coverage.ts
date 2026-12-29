/**
 * The M4 type checker's coverage of M4 programs (#2127; ported from `tools/python/check_coverage.py`,
 * #1995): what share of the generator's statements `crates/verne/lower/proofs/CheckSound.antt`'s
 * `chk_top` accepts, and so proves `Stable`.
 *
 *     bun tools/typescript/src/check_coverage.ts                         3000 programs from `genM4Program`, seed 1000
 *     bun tools/typescript/src/check_coverage.ts --programs 500 --seed 7
 *     bun tools/typescript/src/check_coverage.ts --agree 15              also write proofs/CheckAgree.antt: the first 15
 *                                                                        programs' answers, each a `refl` proof of the kernel's `chk_top`
 *     bun tools/typescript/src/check_coverage.ts --rows                  the checker's table, from `Base.return_types`
 *
 * The checking is `tools/julia/check_coverage.jl`, a mirror of `chk_top` over Julia's `Meta.parseall`,
 * run through `tools/shell/julia_probe.sh`. Each program's declarations come from its own code: a
 * top-level assignment whose right side checks (re-)declares its global with that side's type, from then
 * on (`env_top`). `--agree` keeps the mirror honest: a build of `lower` checks each of its answers against
 * the kernel's `chk_top`.
 *
 * The programs are eval's M4 programs, `lib/difftest_gens/common.ts`'s `genM4Program`, each from its own
 * stream (`PyRandom(seed + i)`): the ones the Python tool drew from `gen_m4_program`, byte for byte.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { crateDir } from "../lib/crate_dirs.ts";
import { Choices, genM4Program, intBytes } from "../lib/difftest_gens/common.ts";
import { writeErr, writeOut } from "../lib/output.ts";
import { PyRandom } from "../lib/pyrandom.ts";
import { ROOT, splitLines } from "../lib/toolkit.ts";

const MIRROR = join(ROOT, "tools/julia/check_coverage.jl");
const PROBE = join(ROOT, "tools/shell/julia_probe.sh");
const SEP = "\n#==CASE==#\n";
const ANSWER: Record<string, string> = {
  Int: "some tint",
  Bool: "some tbool",
  Float: "some tfloat",
  Nothing: "some tnothing",
  None: "some tnone",
  refused: "none",
};
/** The definitions the kernel opens to lex, parse and check a program. */
const UNFOLD = `
lx.code lx.with_suffix lx.takes_suffix lx.operator_token lx.equals lx.less lx.greater lx.plus lx.minus lx.star
lx.slash lx.percent lx.caret lx.bar lx.ampersand lx.exclaim lx.with_equals lx.after_dot lx.non_ascii_char
lx.non_ascii_symbol
Rattle.syntax.specs.Classes.prec Rattle.syntax.specs.Classes.is_operator Rattle.syntax.specs.Classes.is_literal
Rattle.syntax.specs.Classes.is_contextual_keyword Rattle.syntax.specs.Classes.is_error
Rattle.syntax.specs.Classes.is_number Rattle.syntax.specs.Classes.is_keyword
Rattle.syntax.specs.Classes.is_takes_suffix_flag
Rattle.lexer.specs.Unicode.is_operator_suffix Rattle.lexer.specs.Unicode.is_space
Rattle.lexer.specs.Unicode.is_identifier Rattle.lexer.specs.Unicode.is_identifier_start
Rattle.lexer.specs.Unicode.is_operator Rattle.lexer.specs.Unicode.is_operator_without_suffix
Rattle.eval.specs.Builtins.call Rattle.eval.specs.Builtins.printed_raw Rattle.eval.specs.BaseNames.is_base_export
Rattle.eval.specs.BaseNames.is_base_public
Rattle.eval.specs.Ops.op_of
Rattle.unicode.specs.GraphemeTable.property
Rattle.normalize.specs.decomp_of Rattle.normalize.specs.decomp_index Rattle.normalize.specs.ccc
Rattle.normalize.specs.comp_index
`
  .split(/\s+/)
  .filter(Boolean)
  .join(" ");

/** `count` programs from eval's M4 generator, each from its own stream (seed, seed + 1, ...). */
export function programs(count: number, seed: bigint): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(Buffer.from(intBytes(genM4Program(new Choices(null, new PyRandom(seed + BigInt(i)))))).toString("utf8"));
  return out;
}

/** A program as an AnTT `bytes` literal's text, ending in a newline. */
export function anttBytes(src: string): string {
  const text = src.endsWith("\n") ? src : `${src}\n`;
  return text.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("\n", "\\n");
}

/** The declarations `x=Int,y=Bool` as a `TyEnv`. */
export function anttEnv(decls: string): string {
  const items = decls
    .split(",")
    .filter(Boolean)
    .map((d) => d.split("="));
  return items.map(([n, t]) => `(bytes "${n}", t${(t ?? "").toLowerCase()})`).join(" ∷ ") + (items.length ? " ∷ []" : "[]");
}

/** A statement's answer: its program and statement (from 1), the declarations before it, and the mirror's answer. */
export type AnswerRecord = [number, number, string, string];

/** CheckAgree.antt: each statement of the first `count` programs, with the mirror's answer as a `refl`. */
export function agreeFile(progs: string[], dump: AnswerRecord[], count: number): string {
  const lines = [
    "from RattleGenerated.Prelude use ThisTarget",
    "mod CheckAgree ⦃this_target : ThisTarget⦄ where",
    "",
    "-- Written by tools/typescript/src/check_coverage.ts --agree (#2127): the coverage mirror's answers, each",
    "-- checked against the kernel's `chk_top` by `refl`. Programs from `genM4Program`; rewrite, don't edit.",
    "from Prim.Native.Nat use ℕ, suc, zero",
    "from std.List use List, [], ◌∷◌",
    "from std.Option use Option, some, none",
    "from std.Path use refl, ◌≡◌",
    "from text.TextBytes use bytes",
    "use Rattle.lexer.specs.Lex as lx",
    "use Rattle.ast.specs as ast",
    "from Rattle.ast.specs use Expr, kw",
    "from Rattle.lower.specs.Run use flat",
    "from Rattle.lower.crate.proofs.Claims use program_of",
    "from Rattle.lower.crate.proofs.Check use Ty, tint, tbool, tfloat, tnothing, tnone",
    "from Rattle.lower.crate.proofs.CheckSound use chk_top",
    "",
    "abbrev pub nth : List Expr → ℕ → Expr",
    "nth [] k = kw",
    "nth (x ∷ xs) zero = x",
    "nth (x ∷ xs) (suc k) = nth xs k",
    "",
  ];
  for (let pi = 1; pi <= count; pi++) {
    lines.push(`abbrev pub p${pi} : List Expr`, `p${pi} = (flat (ast.spine (program_of (bytes "${anttBytes(progs[pi - 1] ?? "")}"))).1)`, "");
    for (const [p, si, decls, ans] of dump) {
      if (p !== pi) continue;
      const answer = ANSWER[ans];
      if (answer === undefined) throw new Error(`KeyError: '${ans}'`);
      lines.push(`pub a${pi}-${si} : chk_top 16 (${anttEnv(decls)}) (nth p${pi} ${si - 1}) ≡ ${answer}`, `unfolding ${UNFOLD}`, `a${pi}-${si} = refl`, "");
    }
  }
  return lines.join("\n");
}

const USAGE = "usage: check_coverage.ts [-h] [--programs PROGRAMS] [--seed SEED] [--agree N] [--rows]\n";

interface Args {
  programs: number;
  seed: bigint;
  agree: number;
  rows: boolean;
}

/** The arguments, or "help"; a bad one throws with its message. */
export function parseArgs(argv: string[]): Args | "help" {
  const args: Args = { programs: 3000, seed: 1000n, agree: 0, rows: false };
  for (let i = 0; i < argv.length; i++) {
    const [flag = "", inline] = (argv[i] ?? "").split(/=(.*)/s, 2);
    if (flag === "-h" || flag === "--help") return "help";
    if (flag === "--rows") {
      args.rows = true;
      continue;
    }
    if (!["--programs", "--seed", "--agree"].includes(flag)) throw new Error(`unrecognized arguments: ${argv[i]}`);
    const value = inline ?? argv[++i];
    if (value === undefined || !/^[-+]?\d+$/.test(value.trim())) throw new Error(`argument ${flag}: expected an integer, got ${value ?? "nothing"}`);
    if (flag === "--programs") args.programs = Number(value);
    else if (flag === "--seed") args.seed = BigInt(value.trim());
    else args.agree = Number(value);
  }
  return args;
}

export function main(argv: string[]): number {
  let args: Args | "help";
  try {
    args = parseArgs(argv);
  } catch (e) {
    writeErr(`${USAGE}check_coverage.ts: error: ${(e as Error).message}\n`);
    return 2;
  }
  if (args === "help") {
    writeOut(USAGE);
    return 0;
  }
  if (args.rows) return spawnSync(PROBE, [MIRROR, "rows"], { stdio: "inherit" }).status ?? 1;
  const progs = programs(args.programs, args.seed);
  const tmp = mkdtempSync(join(tmpdir(), "check-coverage-"));
  let records: AnswerRecord[];
  try {
    const src = join(tmp, "programs.txt");
    const dump = join(tmp, "dump.tsv");
    writeFileSync(src, progs.join(SEP));
    const run = spawnSync(PROBE, [MIRROR, "measure", src, dump], { encoding: "utf8", maxBuffer: 1 << 30 });
    writeOut(run.stdout ?? "");
    if (run.status !== 0) {
      writeErr(run.stderr ?? "");
      return run.status ?? 1;
    }
    records = splitLines(readFileSync(dump, "utf8")).map((l) => {
      const [p, s, d, a] = l.split("\t");
      return [Number(p), Number(s), d ?? "", a ?? ""];
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  if (args.agree) {
    const agree = join(crateDir("lower"), "proofs/CheckAgree.antt");
    writeFileSync(agree, `${agreeFile(progs, records, args.agree)}\n`);
    const n = records.filter((r) => r[0] <= args.agree).length;
    writeOut(`wrote ${relative(ROOT, agree)}: ${n} statements; a build of lower checks them\n`);
  }
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

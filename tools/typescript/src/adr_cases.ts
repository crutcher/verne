#!/usr/bin/env bun
/**
 * ADR 0001's fixed cases (#142; ported from `tools/python/adr_cases.py`, #829): where Verne deliberately
 * differs from Julia, in one list. Their write-ups and index are in variants/.
 *
 *     bun tools/typescript/src/adr_cases.ts           print the cases, and where each is encoded
 *     bun tools/typescript/src/adr_cases.ts --check   check that each case's write-up exists, that variants/README.md's
 *                                                     table is this list, and that every place named cites its case
 *     bun tools/typescript/src/adr_cases.ts --table   print variants/README.md's table of cases
 *
 * A case is set aside, tested or explained in several places: the spec tools' comparisons, the
 * difftest's generators, the conformance tests and the crates' tests. Each place cites the case by its
 * number (`case 0002`, or `cases 0002 and 0003`) or links its write-up, so a case added here and not
 * there, or there and not here, shows up.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { ROOT, WORD } from "../lib/toolkit.ts";

/** The write-ups, and the index whose table this list makes (variants/README.md). */
const ADR = "variants";
const SELF = "tools/typescript/src/adr_cases.ts";

/** A case: its number, write-up, issue, what Julia gets wrong, and the places that encode it. */
export type Case = { n: string; file: string; issue: number; what: string; places: string[] };

export function cases(): Case[] {
  const lexer = cratePath("lexer");
  const types = cratePath("types");
  return [
    {
      n: "0001",
      file: "0001-overlong-utf8-after-word.md",
      issue: 45,
      what: "The lexer throws on a word followed by an overlong UTF-8 encoding (closed: fixed in Julia 1.14)",
      places: [`${lexer}/README.md`],
    },
    {
      n: "0002",
      file: "0002-prime-after-closing-delimiter.md",
      issue: 47,
      what: "A `'` after a closing quote opens a character, swallowing the code after it",
      places: ["tools/typescript/src/spec_lex.ts", "tools/typescript/src/spec_parse.ts", "tools/typescript/lib/difftest_gens/cli.ts", "tests/conformance/fixed/README.md", `${lexer}/README.md`],
    },
    {
      n: "0003",
      file: "0003-prime-after-suffixed-prime.md",
      issue: 370,
      what: "A `'` after a suffixed adjoint opens a character, swallowing the code after it (new in 1.14)",
      places: ["tools/typescript/src/spec_lex.ts", "tests/conformance/fixed/README.md"],
    },
    {
      n: "0004",
      file: "0004-unsound-tuples-of-unions.md",
      issue: 540,
      what: "`<:` is unsound on tuples of unions",
      places: [`${types}/tests/src/subtype_tests.rt`, `${types}/PROOFS.md`, "tests/conformance/run/known_differences.txt", "docs/rules/types.md"],
    },
    {
      n: "0005",
      file: "0005-no-vararg-length-split.md",
      issue: 579,
      what: "`<:` doesn't split a `Vararg` on the left by length",
      places: [`${types}/tests/src/subtype_tests.rt`, `${types}/PROOFS.md`],
    },
    {
      n: "0006",
      file: "0006-kind-cover-over-tuples.md",
      issue: 598,
      what: "`<:` isn't transitive through `Type{T}`'s kind cover over tuples",
      places: [`${types}/tests/src/subtype_tests.rt`, `${types}/PROOFS.md`],
    },
    // 0007 and 0008 (#2012): their other places (the CLI's README, the syntax-errors folder, bigint's
    // README and spec, the difftest's generators) gain their citations under #963.
    {
      n: "0007",
      file: "0007-closer-at-first-byte.md",
      issue: 537,
      what: "A file whose first byte is `)` or `]` fails with an `AssertionError`, not a `ParseError` (new in 1.14)",
      places: ["README.md"],
    },
    {
      n: "0008",
      file: "0008-bigint-second-sign.md",
      issue: 189,
      what: "`parse(BigInt, …)` accepts a second sign and inner spaces that every other integer type rejects",
      places: ["README.md", "tests/difftest/bigint/README.md"],
    },
    {
      n: "0009",
      file: "0009-bottom-bound-specificity.md",
      issue: 2393,
      what: "Two types can each be more specific than the other, through a variable bounded by `Union{}`",
      places: [`${types}/tests/src/gspecific_tests.rt`, `${types}/specs/GSpecific.antt`, "README.md"],
    },
    {
      n: "0010",
      file: "0010-unpacking-value.md",
      issue: 3035,
      what: "An assignment that unpacks into its own right-hand side has the wrong value",
      places: ["tests/conformance/run/known_differences.txt", "docs/rules/assignment.md"],
    },
    {
      n: "0011",
      file: "0011-static-parameter-order.md",
      issue: 3053,
      what: "Whether a static parameter has a value can depend on how the `where` is written",
      places: [
        `${types}/specs/GSearch.antt`, `${types}/tests/src/gsearch_tests.rt`,
        `${cratePath("eval")}/specs/EvalIr.antt`, "tests/conformance/run_check/src/lib.rt",
        "tests/conformance/run/method_static_order.jl", "tests/conformance/run/method_static_relation.jl",
        "tests/conformance/run/method_static_bound_pin.jl", "tests/conformance/run/method_static_bound_outer.jl",
        "tests/conformance/run/method_static_kind_bound.jl",
      ],
    },
    {
      n: "0012",
      file: "0012-default-argument.md",
      issue: 3034,
      what: "A positional default changes an argument already given",
      places: ["tests/conformance/run/known_differences.txt", "crates/verne/lower/specs/Desugar.antt"],
    },
    {
      n: "0013",
      file: "0013-string-search.md",
      issue: 2854,
      what: "A string search matches only part of a character",
      places: [
        "tests/conformance/run/known_differences.txt", "crates/verne/eval/specs/Text.antt", "tools/julia/difftest/eval.jl",
      ],
    },
    {
      n: "0014",
      file: "0014-blank-indentation.md",
      issue: 3040,
      what: "Blank lines change the indentation of a triple-quoted string",
      places: ["tests/conformance/run/known_differences.txt", "crates/verne/syntax/specs/Parse.antt"],
    },
    {
      n: "0015",
      file: "0015-keyword-order.md",
      issue: 3596,
      what: "A keyword call reads earlier names too late",
      places: ["tests/conformance/run/known_differences.txt", "crates/verne/lower/specs/Desugar.antt"],
    },
    {
      n: "0016",
      file: "0016-update-operands.md",
      issue: 3668,
      what: "An update reads its receiver too late",
      places: [
        "tests/conformance/run/known_differences.txt", "crates/verne/lower/specs/Desugar.antt",
        "tools/julia/difftest/lower.jl", "tests/difftest/lower/regressions.txt",
      ],
    },
    // Its other places (lower's specs, the conformance test, known_differences.txt) come with #1448, which builds macros.
    {
      n: "0017",
      file: "0017-macro-world.md",
      issue: 3060,
      what: "A macro in a module's body doesn't see what the statement before it defined (new in 1.14)",
      places: ["docs/frontier/rfcs/07-staged-top-level.md"],
    },
    {
      n: "0018",
      file: "0018-unsigned-range-index.md",
      issue: 4451,
      what: "An unsigned index can't reach a range's negative element",
      places: ["tests/conformance/run/known_differences.txt", "crates/verne/eval/specs/Builtins.antt"],
    },
  ];
}

/** The ADR's table of cases, as this list makes it. */
export function table(all: Case[] = cases()): string {
  const rows = ["| Case | Bug | Issue |", "|---|---|---|"];
  for (const c of all) rows.push(`| [${c.n}](${c.file}) | ${c.what} | #${c.issue} |`);
  return rows.join("\n");
}

/** Python's `\b` (Unicode-aware) before and after a run of word characters. */
const NOT_WORD_BEFORE = `(?<!${WORD})`;
const NOT_WORD_AFTER = `(?!${WORD})`;

/** Whether a text cites case `n`: `case NNNN`, `cases …NNNN…` in a list, or a link to its write-up. */
export function cited(text: string, n: string, writeup: string): boolean {
  if (text.includes(writeup)) return true;
  // Python's `\d` is any Unicode decimal digit.
  const re = new RegExp(`${NOT_WORD_BEFORE}cases? (?:\\p{Nd}{4}(?:,| and|,? and) )*${n}${NOT_WORD_AFTER}`, "u");
  return re.test(text);
}

const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

/** The problems found, as lines. */
export function check(all: Case[] = cases(), root: string = ROOT): string[] {
  const problems: string[] = [];
  for (const c of all) {
    if (!isFile(join(root, ADR, c.file))) problems.push(`case ${c.n}: no write-up ${ADR}/${c.file}`);
    for (const place of c.places) {
      const path = join(root, place);
      if (!isFile(path)) problems.push(`case ${c.n}: ${place} doesn't exist`);
      else if (!cited(readFileSync(path, "utf8"), c.n, c.file)) problems.push(`case ${c.n}: ${place} doesn't cite it (\`case ${c.n}\`)`);
    }
  }
  const readme = readFileSync(join(root, ADR, "README.md"), "utf8");
  if (!readme.includes(table(all))) {
    problems.push(`variants/README.md: its table of cases isn't ${SELF}'s (\`--table\` prints it)`);
  }
  const listed = new Set(all.map((c) => c.file));
  const files = existsSync(join(root, ADR)) ? readdirSync(join(root, ADR)) : [];
  for (const f of files.filter((f) => /^[0-9]{4}-.*\.md$/s.test(f)).sort()) {
    if (!listed.has(f)) problems.push(`${f}: a write-up that ${SELF} doesn't list`);
  }
  return problems;
}

const USAGE = "usage: adr_cases.ts [-h] [--check] [--table]";

export function main(argv: string[]): number {
  let doCheck = false;
  let doTable = false;
  for (const a of argv) {
    if (a === "-h" || a === "--help") {
      console.log(USAGE);
      return 0;
    } else if (a === "--check") doCheck = true;
    else if (a === "--table") doTable = true;
    else {
      console.error(`${USAGE}\nadr_cases.ts: error: unrecognized arguments: ${a}`);
      return 2;
    }
  }
  const all = cases();
  if (doTable) {
    console.log(table(all));
    return 0;
  }
  if (doCheck) {
    const problems = check(all);
    for (const p of problems) console.log(`error: ${p}`);
    console.log(`${all.length} cases` + (problems.length ? "" : ", each written up, in variants/README.md's table, and cited where it is encoded"));
    return problems.length ? 1 : 0;
  }
  for (const c of all) console.log(`${c.n} (#${c.issue}): ${c.what}\n    ${c.places.join(", ")}`);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

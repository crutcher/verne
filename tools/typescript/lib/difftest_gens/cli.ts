/**
 * cli's difftest generators and operations (#1982; ported from `tools/python/difftest_gens/cli.py`):
 * what only cli's operations reach, then `GENERATORS` and `CRATE`, one entry a line. What other crates
 * use too is in `common.ts`.
 */
import { cratePath } from "../crate_dirs.ts";
import { a, at, bytesInt, type Choices, type Generator } from "./common.ts";
import type { Crate } from "./index.ts";

// The pieces as bytes; `a("…")` is a string's UTF-8 (`"é"` is U+00E9, `"e\u0301"` the same letter decomposed).
const REPORT_PIECES = [
  a("\n"), a("\t"), a(" "), a("x"), a("y = "), a("1 2"), a("("), a(")"), a("["), a("]"), a("f(a,"), a("\n  b c)"), a("begin\n"), a("end"),
  a("一二 = "), a("\u00e9"), a("e\u0301"), a("β = "), a("@@"), a('"s'), a("'"), a("1 +"), a("="), a(";;"), a("\\"),
  [0xff], a("\r\n"), a("#c\n"), a("if x"), a("a.b."), a("::"), a("😀"), [0x01], a("  "), a("(1,\n2,\n3,\n4,\n5 6)"),
  // Spaces past ASCII, which the marker line keeps as they are (`isspace`, #1758).
  a("\u3000"), a("\u00a0"), a("\u2028"), a("\u0301"),
];

/**
 * Text for a syntax error's report (#533): lines with errors, tabs, wide or combining characters and
 * spaces past ASCII before them, brackets left open over several lines, and errors at the end of the text.
 */
export function genReportText(c: Choices): bigint {
  const out: number[] = [];
  for (let i = 1n + c.draw(11); i > 0n; i--) out.push(...at(REPORT_PIECES, c.draw(REPORT_PIECES.length - 1)));
  return bytesInt(out);
}

const PATH_PIECES = ["/", "/", ".", "..", "a", "b", "ab", "/./", "/../", "//", ".a", "a.", "..."].map(a);

/**
 * A path's text for Julia's `abspath` (#487): up to 12 bytes, dense in what `normpath` treats specially
 * (`/`, `.`, `..`, empty segments), with short names.
 */
export function genPathText(c: Choices): bigint {
  const out: number[] = [];
  for (let i = c.draw(6); i > 0n; i--) out.push(...at(PATH_PIECES, c.draw(PATH_PIECES.length - 1)));
  return bytesInt(out.slice(0, 12));
}

const PROGRAM_PIECES = [
  a("\n"), a("\t"), a(" "), a("x = 1\n"), a("y = "), a("1 2"), a("("), a(")"), a("["), a("]"), a("g(1,"), a("\n  2 3)"), a("begin\n"), a("end"),
  a("一二 = "), a("\u00e9 = 2\n"), a("β = "), a("@@"), a('"s'), a("'"), a("1 +"), a("="),
  a("\r\n"), a("#c\n"), a("if true"), a("::"), a("😀"), a("  "), a("(1,\n2,\n3 4)"), a("function f(\n"), a("z = [1 2;\n3 4 5\n"), a("let\n"),
  a(";;"), a("; k = "),
];

/**
 * A program for a syntax error's whole report (#533): as genReportText's pieces, but never a closing
 * bracket first (Julia 1.14.0-rc1 crashes on one, #537) and no bare `\`, a Base name that verne refuses
 * before it reaches the error. One known difference is left out: a closed string that a `'` could follow
 * (ADR 0001 case 0002, #47: Julia's lexer swallows what follows `"…"'`, which verne fixes). `;;` and
 * `; k = ` make `parameters`, which Julia's tree moves, so they decide which error node it lifts (#569).
 */
export function genProgramText(c: Choices): bigint {
  let out: number[] = [];
  for (let i = 1n + c.draw(11); i > 0n; i--) out.push(...at(PROGRAM_PIECES, c.draw(PROGRAM_PIECES.length - 1)));
  if (out[0] === 0x29 || out[0] === 0x5d) out = [0x0a, ...out];
  return bytesInt(out);
}

export const GENERATORS: Record<string, Generator> = {
  reporttext: genReportText,
  programtext: genProgramText,
  pathtext: genPathText,
};

export const CRATE: Crate = {
  driver: `//${cratePath("cli")}/driver:cli_driver_unproved`,
  binary: `bazel-bin/${cratePath("cli")}/driver/cli_driver_unproved`,
  ops: {
    showerror: ["reporttext"],
    showerrorany: ["source"],
    stderr: ["programtext"],
    abspath: ["pathtext", "pathtext"],
    // lower's `piped`, with the trees and the machine under the session's own bindings (#3852).
    live: ["pipemask", "piperun"],
  },
};

/**
 * ast's difftest generators and operations (#1990; ported from `tools/python/difftest_gens/ast.py`):
 * what only ast's operations reach, then `GENERATORS` and `CRATE`, one entry a line. The program
 * generators it mixes (definitions, arguments, calls, names, generators, M5's statements) are
 * `common.ts`'s.
 */
import { cratePath } from "../crate_dirs.ts";
import {
  a,
  bytesInt,
  type Choices,
  type Generator,
  genArgsProgram,
  genCallProgram,
  genCharLiteral,
  genDefProgram,
  genEscapeText,
  genGenProgram,
  genM5Program,
  genNameProgram,
  intBytes,
  ix,
} from "./common.ts";
import type { Crate } from "./index.ts";

/**
 * For ast's conversion: a seventh each function definitions (`genDefProgram`), heads with rows
 * (`genArgsProgram`), the rewrites of calls (`genCallProgram`), names and definitions (`genNameProgram`),
 * generators and n-d arrays (`genGenProgram`) and string and character literals (`genStringProgram`), the
 * rest M5's programs.
 */
export function genAstProgram(c: Choices): bigint {
  const k = c.draw(6);
  if (k === 0n) return genDefProgram(c);
  if (k === 1n) return genArgsProgram(c);
  if (k === 2n) return genStringProgram(c);
  if (k === 3n) return genCallProgram(c);
  if (k === 4n) return genNameProgram(c);
  if (k === 5n) return genGenProgram(c);
  return genM5Program(c);
}

const GOOD = ["a", "Z", " ", "\u00e9", "\\n", "\\t", "\\\\", '\\"', "\\$", "\\x41", "\\xe2\\x88\\x80", "\\xff", "\\u00e9", "\\U1f600", "\\ud800", "\\101", "\\0", "\\e"].map(a);
const INDENTS = ["", "  ", "    ", "\t", " \t"].map(a);
const CONTINUED = ["", "  ", "\t"].map(a);

/** `bytes` without any of the bytes `drop` (Python's `.replace(b, b"")`, for one-byte `b`s). */
const without = (bytes: readonly number[], ...drop: number[]): number[] => bytes.filter((b) => !drop.includes(b));

/** `count` drawn byte strings of `f`, concatenated with `sep` between (Python's `sep.join(f() for _ in range(count))`). */
function joinedBytes(count: bigint, sep: readonly number[], f: () => number[]): number[] {
  const out: number[] = [];
  for (let i = 0n; i < count; i++) {
    if (i !== 0n) out.push(...sep);
    out.push(...f());
  }
  return out;
}

/**
 * String and character literals for ast's conversion (#70), a statement or two of `x = ` one: a string
 * dense with escapes (`genEscapeText`); a triple-quoted one whose lines are indented, its indentation
 * trivia; a backslash before a newline, which splits a string into chunks; interpolations of names,
 * numbers and string literals (`"a$("b")"`, which Julia wraps in a `string` of its own, #1508); and
 * characters (`genCharLiteral`).
 */
export function genStringProgram(c: Choices): bigint {
  // A quarter texts dense with escapes, good and bad (most bad ones make a parse error); the rest good.
  const plain = (): number[] => {
    if (c.draw(3) === 0n) return without(intBytes(genEscapeText(c)), 0x22, 0x24);
    return joinedBytes(c.draw(6), [], () => ix(GOOD, c.draw(GOOD.length - 1)));
  };

  const literal = (): number[] => {
    const k = c.draw(5);
    if (k === 0n) return [...a('"'), ...plain(), ...a('"')];
    if (k === 1n) {
      const indent = ix(INDENTS, c.draw(4));
      const lines = joinedBytes(1n + c.draw(3), [], () => [...indent, ...without(plain(), 0x0a, 0x0d), 0x0a]);
      return [...a('"""\n'), ...lines, ...(c.draw(1) !== 0n ? indent : []), ...a('"""')];
    }
    if (k === 2n) {
      const first = plain();
      const gap = ix(CONTINUED, c.draw(2));
      return [...a('"'), ...first, ...a("\\\n"), ...gap, ...plain(), ...a('"')];
    }
    if (k === 3n) {
      // Python builds the list, three of its entries drawn, before it draws an index.
      const p0 = plain();
      const p5 = plain();
      const p6 = plain();
      const parts = [p0, a("$x"), a("$(y)"), a("$(1)"), a("$(x + 1)"), p5, [...a('$("'), ...p6, ...a('")')], a('$(("b"))')];
      return [...a('"'), ...joinedBytes(1n + c.draw(3), [], () => ix(parts, c.draw(7))), ...a('"')];
    }
    return [...a("'"), ...without(intBytes(genCharLiteral(c)), 0x27), ...a("'")];
  };

  return bytesInt(joinedBytes(1n + c.draw(1), a("\n"), () => [...a("x = "), ...literal()]));
}

const NAME_POOL = [
  0x61, 0x65, 0x75, 0x41, 0x5f, 0x31, 0x25b, 0xb5, 0xb7, 0x387, 0x2212, 0x210f, 0x3b5, 0x3bc, 0x22c5, 0x301, 0x300, 0x308, 0x304, 0x327,
  0x323, 0x31b, 0x345, 0x342, 0x344, 0x340, 0x5b0, 0x5bc, 0x5c1, 0x93c, 0xe9, 0xc5, 0x212b, 0x2126, 0xf900, 0x1e69, 0x1f00, 0x1fb3,
  0x958, 0xf73, 0x1100, 0x1161, 0x11a8, 0xac00, 0xac01, 0xb3e, 0xb47, 0xb57, 0x3099, 0x304b, 0x1d15e, 0x1d160, 0x2adc, 0x16d67, 0x16d63,
].map(BigInt);
const NAME_RANGES: [bigint, bigint][] = (
  [
    [0x300, 0x36f], [0x1100, 0x11ff], [0xac00, 0xd7a3], [0x1e00, 0x1fff], [0x80, 0x24f], [0x370, 0x3ff], [0x590, 0x5ff], [0x900, 0xdff],
    [0x3040, 0x30ff], [0xf900, 0xfaff], [0x1d100, 0x1d1ff],
  ] as const
).map(([lo, hi]) => [BigInt(lo), BigInt(hi)]);

/** Python's `chr(p)`, encoded as UTF-8 later: raising where `chr` does (out of range) or the encoding does (a surrogate). */
function scalar(p: bigint): string {
  if (p < 0n || p > 0x10ffffn) throw new Error(`ValueError: chr() arg not in range(0x110000)`);
  if (0xd800n <= p && p <= 0xdfffn) throw new Error("UnicodeEncodeError: surrogates not allowed");
  return String.fromCodePoint(Number(p));
}

/**
 * A name's text for Julia's normalization (#527): up to 6 code points, from a pool of what NFC and Julia's
 * fold touch (the folded characters, marks of several classes, composites and their parts, singletons,
 * exclusions, Hangul), from ranges dense with them, or any scalar value.
 */
export function genNameText(c: Choices): bigint {
  let out = "";
  for (let i = 0n, n = 1n + c.draw(5); i < n; i++) {
    const how = c.draw(3);
    let p: bigint;
    if (how <= 1n) p = ix(NAME_POOL, c.draw(NAME_POOL.length - 1));
    else if (how === 2n) {
      const [lo, hi] = ix(NAME_RANGES, c.draw(NAME_RANGES.length - 1));
      p = lo + c.draw(hi - lo);
    } else {
      p = c.draw(0x10ffff);
      if (0xd800n <= p && p <= 0xdfffn) p = 0x61n;
    }
    out += scalar(p);
  }
  return bytesInt(a(out));
}

export const GENERATORS: Record<string, Generator> = {
  astprog: genAstProgram,
  nametext: genNameText,
};

export const CRATE: Crate = {
  driver: `//${cratePath("ast")}/driver:ast_driver_unproved`,
  binary: `bazel-bin/${cratePath("ast")}/driver/ast_driver_unproved`,
  ops: {
    expr: ["astprog"],
    symbol: ["nametext"],
  },
};

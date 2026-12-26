/**
 * eval's difftest generators and operations (#1989; ported from `tools/python/difftest_gens/eval.py`):
 * what only eval's operations reach, then `GENERATORS` and `CRATE`, one entry a line. What other crates
 * use too is in `common.ts`, M4's programs (`genM4Program`) among them.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cratePath } from "../crate_dirs.ts";
import { ROOT } from "../toolkit.ts";
import { at, type Choices, edgyWord, type Generator, genF64Print, genIntNear, pyMod, W } from "./common.ts";
import type { Crate } from "./index.ts";

let evalNames: string[] | null = null;

/** The names eval's driver calls, in order: builtins.tsv's rows flagged `fuzz` (#1766). Read once, when first asked. */
export function evalNameList(): string[] {
  if (evalNames === null) {
    const table = readFileSync(join(ROOT, cratePath("eval"), "builtins.tsv"), "utf8").split(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/).slice(1);
    evalNames = table.flatMap((t) => {
      const fields = t.split("\t");
      return fields.length === 8 && (fields[7] as string).split(",").includes("fuzz") ? [fields[1] as string] : [];
    });
  }
  return evalNames;
}

/** How many names eval's driver calls. */
export function countEvalNames(): number {
  return evalNameList().length;
}

/** The index of builtin `name` among the names eval's driver calls; throws if it isn't one. */
export function evalNameIndex(name: string): bigint {
  const i = evalNameList().indexOf(name);
  if (i < 0) throw new Error(`eval's driver calls no builtin named ${name}: builtins.tsv has no row for it flagged fuzz`);
  return BigInt(i);
}

/** A builtin of eval's driver, by its index in tools/julia/difftest/eval.jl's NAMES. */
export const genBuiltin: Generator = (c) => c.draw(countEvalNames() - 1);

/** A float intrinsic of eval's driver, by its index in tools/julia/difftest/eval.jl's INTRINSICS. */
export const genIntrinsic: Generator = (c) => c.draw(23);

/** An integer intrinsic of eval's driver (#2733), by its index in tools/julia/difftest/eval.jl's INT_INTRINSICS. */
export const genIntIntrinsic: Generator = (c) => c.draw(31);

/** The integer types an integer intrinsic is called on: `Int64` (0), `Bool` (1) and the others (4 to 12). */
const INT_TAGS = [0n, 1n, 4n, 5n, 6n, 7n, 8n, 9n, 10n, 11n, 12n];

/**
 * An integer intrinsic's operand's type (#2733): the first any of `INT_TAGS`, the second the same seven
 * times in eight (operands of two types are rc1's `ErrorException`).
 */
export function genIntTag(c: Choices): bigint {
  const tags = c.tags ?? [];
  const last = tags[tags.length - 1];
  const t = last !== undefined && tags.length % 2 === 1 && c.draw(7) !== 0n ? last : at(INT_TAGS, c.draw(INT_TAGS.length - 1));
  tags.push(t);
  c.tags = tags;
  return t;
}

/** An integer intrinsic's first operand's type, which starts a case's tags afresh. */
export function genIntTagFirst(c: Choices): bigint {
  c.tags = [];
  return genIntTag(c);
}

/** A conversion of eval's driver (#2733, layer 3), by its index in tools/julia/difftest/eval.jl's CONVERSIONS. */
export const genConversion: Generator = (c) => c.draw(5);

/**
 * A conversion's target, by the driver's `conv_type` tags: the integer types, `Bool`, `Char`, `String`, and
 * `Float64` four times as often, which `uitofp` and `sitofp` need.
 */
export const genConvType: Generator = (c) => at([0n, 1n, 3n, 3n, 3n, 3n, 4n, 5n, 6n, 7n, 8n, 9n, 10n, 11n, 12n, 19n, 20n], c.draw(16));

/** A conversion's value's tag: an integer of any type, a `Bool`, a `Float64` or a `Char` (19). */
export const genConvTag: Generator = (c) => at([0n, 1n, 3n, 4n, 5n, 6n, 7n, 8n, 9n, 10n, 11n, 12n, 19n], c.draw(12));

/** How many arguments a call has: two most often. */
export const genArity: Generator = (c) => at([0n, 1n, 1n, 2n, 2n, 2n, 3n, 3n], c.draw(7));

/**
 * A value's type: an Int64 most often, then a Float64, a Bool, an integer of another width (4 to 12:
 * `UInt8`, `Int8`, `UInt16`, `Int16`, `UInt32`, `Int32`, `UInt64`, `Int128`, `UInt128`, #1645), nothing,
 * a kind that is no number (13 to 18, #2057: a symbol, a type, a tuple, a range, a struct's instance,
 * a function), and a `BigInt` (19 and 20, #1450: the word's `Int64` value, and that times 2^64 plus the word).
 */
export function genVtag(c: Choices): bigint {
  const t = at([0n, 0n, 0n, 3n, 3n, 1n, 1n, 2n, 4n, 4n, 13n, 13n, 19n], c.draw(12));
  if (t === 13n) return 13n + c.draw(5);
  if (t === 19n) return 19n + c.draw(1);
  return t === 4n ? 4n + c.draw(8) : t;
}

/** A small word, -70 to 70, as a word (Python's `(c.draw(140) - 70) % W`). */
const smallWord = (c: Choices): bigint => pyMod(c.draw(140) - 70n, W);

/**
 * A value's word: small (divisors, shift counts, -1), near an edge, any, or a float's bits (read as the
 * float when the tag says so).
 */
export function genVword(c: Choices): bigint {
  if (c.draw(4) === 0n) return genF64Print(c);
  const k = c.draw(2);
  if (k === 0n) return smallWord(c);
  if (k === 1n) return genIntNear(c);
  return edgyWord(c);
}

// A division focus (#2166): one call in three is of a dividing or ordering builtin, most often of two
// integers of other widths and opposite signedness, with small words, half of them negative. `/` of such a
// pair was wrong for months: each field drawn on its own met one about once in 12,000 cases. The focus is
// kept on the choices `c` (`Choices.focus`, `Choices.tags`), so a case is still a function of its stream.
// By name, so a row added to or retired from builtins.tsv (#2730) moves no index here.
const DIVIDING_NAMES = ["/", "/", "/", "/", "/", "÷", "%", "mod", "fld", "cld", "<"];
let dividing: bigint[] | null = null;
const SIGNED_TAGS = [5n, 7n, 9n, 11n];
const UNSIGNED_TAGS = [4n, 6n, 8n, 10n, 12n];

/**
 * A builtin for a call: `genBuiltin`'s, or one call in three a dividing one (`/` most often, then `÷`,
 * `%`, `mod`, `fld`, `cld` and `<`), which sets the focus.
 */
export function genCallBuiltin(c: Choices): bigint {
  c.focus = c.draw(2) === 0n;
  c.tags = [];
  dividing ??= DIVIDING_NAMES.map(evalNameIndex);
  return c.focus ? at(dividing, c.draw(dividing.length - 1)) : genBuiltin(c);
}

/** A call's arity: `genArity`'s, or under the focus two, three times in four. */
export function genCallArity(c: Choices): bigint {
  if (c.focus && c.draw(3) !== 0n) return 2n;
  return genArity(c);
}

/**
 * A value's type in a call: `genVtag`'s, or under the focus, three times in four, an integer of another
 * width: the first of either signedness, each later one of the signedness the one before lacks.
 */
export function genCallVtag(c: Choices): bigint {
  const tags = c.tags ?? [];
  let t: bigint;
  if (c.focus && c.draw(3) !== 0n) {
    const last = tags[tags.length - 1];
    const signed = last !== undefined && last >= 4n ? UNSIGNED_TAGS.includes(last) : c.draw(1) === 0n;
    const pool = signed ? SIGNED_TAGS : UNSIGNED_TAGS;
    t = at(pool, c.draw(pool.length - 1));
  } else t = genVtag(c);
  tags.push(t);
  c.tags = tags;
  return t;
}

/** A value's word in a call: `genVword`'s, or under the focus, three times in four, a small one, from -70 to 70. */
export function genCallVword(c: Choices): bigint {
  if (c.focus && c.draw(3) !== 0n) return smallWord(c);
  return genVword(c);
}

// The string builtins (#2120): their count in tools/julia/difftest/eval.jl's STR_NAMES, and the driver's
// `str_name`.
export const STR_NAMES = 43;

/** A string builtin of eval's driver, by its index in eval.jl's STR_NAMES. */
export const genStrName: Generator = (c) => c.draw(STR_NAMES - 1);

/** How many arguments a string call has: one or two most often. */
export const genStrArity: Generator = (c) => at([1n, 1n, 2n, 2n, 2n, 3n, 0n], c.draw(6));

const utf8 = (s: string): number[] => [...Buffer.from(s, "utf8")];

/**
 * The pieces strings are made of. Each is one character as Julia's `iterate` groups bytes: ASCII
 * (letters, a space, the escapes `show` writes, a zero byte), two-, three- and four-byte characters, and
 * bad UTF-8 (a lone continuation byte, a lead cut short, an overlong form, a surrogate, past U+10FFFF,
 * 0xff), and the letters and digits that follow a backslash in an escape (`unescape_string`); and white
 * space for `strip` (#2199): `\r`, U+00A0, U+0085, U+2028, U+3000, U+200B (not white space) and an
 * overlong U+0020 of three bytes (white space).
 */
export const STR_PIECES: number[][] = [
  utf8("a"), utf8("b"), utf8("Z"), utf8(" "), utf8("\n"), utf8("\t"), utf8('"'), utf8("\\"), utf8("$"), [0x00], utf8("\u00e9"), utf8("\u2200"),
  utf8("\u{1f600}"), [0x80], [0xbf], [0xc3], [0xe2, 0x88], [0xf0, 0x9f, 0x98], [0xc0, 0x80],
  [0xed, 0xa0, 0x80], [0xf4, 0x90, 0x80, 0x80], [0xff], utf8("x"), utf8("u"), utf8("U"), utf8("7"), utf8("f"), utf8("0"),
  utf8("\r"), utf8("\u00a0"), utf8("\u0085"), utf8("\u2028"), utf8("\u3000"), utf8("\u200b"),
  [0xe0, 0x80, 0xa0],
];

/**
 * A string's bytes: up to eight of `STR_PIECES`, most often two or fewer, so that searches (`occursin`,
 * `startswith`) find a match often enough.
 */
export function genStrBytes(c: Choices): number[] {
  const out: number[] = [];
  for (let i = at([0n, 1n, 1n, 1n, 2n, 2n, 3n, 5n, 8n], c.draw(8)); i > 0n; i--) out.push(...at(STR_PIECES, c.draw(STR_PIECES.length - 1)));
  return out;
}

const hex = (bytes: readonly number[]) => bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
/** A word as 16 hex digits, after Python's `x % 2**64`. */
const word16 = (x: bigint) => pyMod(x, W).toString(16).padStart(16, "0");

/**
 * A string call's argument, as the driver's `str_arg` reads it: a kind digit, then its payload. A
 * `String` most often; an `Int64` index near a string's bounds (-1 to 12, or an edge); a `Char`, one of
 * `STR_PIECES` in Julia's word (the bytes left-aligned), as iterating a string can give it; a
 * `UnitRange{Int64}` near a string's bounds, empty sometimes; a `SubString{String}` of a string, from `i`
 * to `j` near its bounds (#2199).
 */
export function genStrArg(c: Choices): bigint {
  const k = at([2n, 2n, 2n, 1n, 1n, 3n, 4n, 5n, 5n], c.draw(8));
  if (k === 5n) {
    const bs = genStrBytes(c);
    const i = c.draw(bs.length) + 1n;
    // `i - 1 + c.draw(len(bs) + 1 - i) if c.draw(5) else i - 2`: the condition draws first.
    const j = c.draw(5) !== 0n ? i - 1n + c.draw(BigInt(bs.length) + 1n - i) : i - 2n;
    return BigInt(`0x5${word16(i)}${word16(j)}${hex(bs)}`);
  }
  if (k === 2n) return BigInt(`0x2${hex(genStrBytes(c))}`);
  if (k === 1n) {
    const i = c.draw(5) !== 0n ? c.draw(13) - 1n : at([0n, (1n << 63n) - 1n, -(1n << 63n), 1n << 62n], c.draw(3));
    return BigInt(`0x1${word16(i)}`);
  }
  if (k === 4n) {
    const lo = c.draw(13) - 1n;
    const hi = c.draw(5) !== 0n ? lo + c.draw(6) - 2n : at([-1n, (1n << 63n) - 1n], c.draw(1));
    return BigInt(`0x4${word16(lo)}${word16(hi)}`);
  }
  const bs = at(STR_PIECES, c.draw(STR_PIECES.length - 1));
  return BigInt(`0x3${hex([...bs, ...Array(Math.max(0, 4 - bs.length)).fill(0)])}`);
}

/** A `parse` line's function (#2612): `parse` (0) or `tryparse` (1). */
export const genParseTried: Generator = (c) => c.draw(1);

/**
 * A `parse` line's type, by its index in eval.jl's PARSE_TYPES: Int64, Bool, then UInt8 to UInt128, then
 * Float64 (twice as often, since its texts are drawn apart).
 */
export const genParseType: Generator = (c) => (c.draw(12) >= 11n ? 11n : c.draw(10));

/**
 * The pieces a `parse` line's text is made of: digits and letters (in some base or none), signs, the
 * prefixes, `true` and `false`, ASCII and wider white space (U+00A0, U+0085, U+2028, U+3000), and
 * characters that are neither (`é`, `_`, `.`, U+200B).
 */
const PARSE_PIECES: number[][] = [
  "0", "1", "2", "5", "7", "9", "a", "f", "F", "z", "x", "o", "b", "+", "-", " ", "\t", "\n", "\u00a0", "\u0085",
  "\u2028", "\u3000", "\u200b", "\u00e9", "_", ".", "0x", "0o", "0b", "true", "false", "e", "E", "p", "inf", "nan",
].map(utf8);

/**
 * Float texts at the edges of rc1's `Parsers.parsefloat` (#2612): the specials, the largest and smallest
 * floats and just past them, halfway cases, hex floats, and grammar it refuses.
 */
const FLOAT_TEXTS: string[] = [
  "inf", "-Inf", "+infinity", "INFINITY", "infin", "NaN", "-nan", "nan(12)", "nan()", "nan(x)", "0x1p-1074", "0x1p-1075",
  "0x1.fffffffffffffp1023", "0x1.fffffffffffff8p1023", "0x.8p1", "0x1", "0x1.8", "1.7976931348623157e308",
  "1.7976931348623158e308", "1.7976931348623159e308", "2e308", "4.9e-324", "2.4703282292062327e-324",
  "2.4703282292062328e-324", "2.2250738585072011e-308", "9007199254740993", "0.1", "1e23", "", " ", ".", "e5",
  "1.", ".5", "1e+", "1e-", "-.e1", "1e5.0", "1d5", "1f0", "1_000.0", "0b1", "1e999999999999", "1e-999999999999",
  "00000000000000000000000001.5e-25", "\u00a01.0", "1.0\u00a0",
];

/**
 * A `Float64` text: one of `FLOAT_TEXTS`, or a decimal of random digits and exponent (sometimes spaced,
 * signed or in hex).
 */
function floatText(c: Choices): number[] {
  if (c.draw(2) === 0n) return utf8(at(FLOAT_TEXTS, c.draw(BigInt(FLOAT_TEXTS.length) - 1n)));
  const hexed = c.draw(5) === 0n;
  const digit = () => (hexed ? c.draw(15).toString(16) : String(c.draw(9)));
  const run = (n: bigint) => Array.from({ length: Number(n) }, digit).join("");
  const whole = run(c.draw(20));
  const frac = c.draw(2) === 0n ? "" : "." + run(c.draw(20));
  const mark = hexed ? "p" : at(["e", "E"], c.draw(1));
  const exp = c.draw(2) === 0n && !hexed ? "" : `${mark}${at(["", "+", "-"], c.draw(2))}${c.draw(c.draw(1) === 0n ? 30n : 1100n)}`;
  const sign = at(["", "", "-", "+"], c.draw(3));
  const pad = at(["", "", "", " ", "\t\n"], c.draw(4));
  return utf8(`${pad}${sign}${hexed ? "0x" : ""}${whole}${frac}${exp}${pad}`);
}

/**
 * A `Char`'s word for a `parse` line (kind 3, #2612 layer 3): a digit, a letter, the neighbours of `'0'`,
 * `'9'`, `'A'`, `'Z'`, `'a'` and `'z'`, a wider character, a malformed one (`'\x80'`, `typemax(Char)`), or
 * any ASCII character. Only words a decoded `Char` (or `typemax(Char)`) can have: Verne's `Char` is cut at its decoded width, so a malformed word such as `'9'` with
 * trailing `0xff` bytes doesn't arise.
 */
function parseCharWord(c: Choices): bigint {
  const k = c.draw(3);
  if (k === 0n) return (0x30n + c.draw(9)) << 24n;
  if (k === 1n) return (at([0x41n, 0x61n], c.draw(1)) + c.draw(25)) << 24n;
  if (k === 2n) return at([0x2f000000n, 0x3a000000n, 0x40000000n, 0x5b000000n, 0x60000000n, 0x7b000000n, 0xc3a90000n, 0xd9a30000n, 0xefbc9100n, 0xf09f9880n, 0x80000000n, 0xc0000000n, 0xffffffffn], c.draw(12));
  return c.draw(127n) << 24n;
}

/**
 * A `parse` line's text, as `str_arg` reads it (kind 2, a `String`; sometimes kind 5, the whole of it as a
 * `SubString`): pieces; or a type's bound (2^k, 2^k - 1, 2^k + 1 for the widths), signed sometimes,
 * spaced sometimes, in decimal or hex; or a long run of digits, to reach past 128 bits; or a float's text;
 * or, sometimes, a `Char` (kind 3) instead.
 */
export function genParseText(c: Choices): bigint {
  if (c.draw(7) === 0n) return BigInt(`0x3${parseCharWord(c).toString(16).padStart(8, "0")}`);
  let bs: number[] = [];
  const k = c.draw(6);
  if (k >= 5n) {
    bs = floatText(c);
  } else if (k <= 1n) {
    for (let i = at([0n, 1n, 2n, 2n, 3n, 4n, 6n, 9n], c.draw(7)); i > 0n; i--) bs.push(...at(PARSE_PIECES, c.draw(BigInt(PARSE_PIECES.length) - 1n)));
  } else if (k <= 3n) {
    const e = at([7n, 8n, 15n, 16n, 31n, 32n, 63n, 64n, 127n, 128n], c.draw(9));
    const n = (1n << e) + c.draw(2) - 1n;
    const hexed = c.draw(3) === 0n;
    const sign = at(["", "", "-", "+"], c.draw(3));
    const pad = at(["", "", " ", "\t"], c.draw(3));
    bs = utf8(`${pad}${sign}${hexed ? "0x" + n.toString(16) : n.toString()}${pad}`);
  } else {
    const digits: string[] = [];
    for (let i = c.draw(44) + 1n; i > 0n; i--) digits.push(String(c.draw(9)));
    bs = utf8(at(["", "-", "0x", "0b"], c.draw(3)) + digits.join(""));
  }
  if (c.draw(4) === 0n) return BigInt(`0x5${word16(1n)}${word16(BigInt(bs.length))}${hex(bs)}`);
  return BigInt(`0x2${hex(bs)}`);
}

/**
 * A function of a `seq` line (#2057), by its index in eval.jl's SEQ_NAMES: `length`, `getindex`, `first`,
 * `last`, `iterate`, `lastindex`, `firstindex`.
 */
export const genSeqName: Generator = (c) => c.draw(6);

export const GENERATORS: Record<string, Generator> = {
  intrinsic: genIntrinsic,
  iintrinsic: genIntIntrinsic,
  itag1: genIntTagFirst,
  itag: genIntTag,
  conversion: genConversion,
  ctype: genConvType,
  ctag: genConvTag,
  callbuiltin: genCallBuiltin,
  callarity: genCallArity,
  calltag: genCallVtag,
  callword: genCallVword,
  builtin: genBuiltin,
  arity: genArity,
  vtag: genVtag,
  vword: genVword,
  seqname: genSeqName,
  sname: genStrName,
  sarity: genStrArity,
  sarg: genStrArg,
  ptried: genParseTried,
  ptype: genParseType,
  ptext: genParseText,
};

export const CRATE: Crate = {
  driver: `//${cratePath("eval")}/driver:eval_driver_unproved`,
  binary: `bazel-bin/${cratePath("eval")}/driver/eval_driver_unproved`,
  ops: {
    call: ["callbuiltin", "callarity", "calltag", "callword", "calltag", "callword", "calltag", "callword"],
    seq: ["seqname", "arity", "vtag", "vword", "vtag", "vword", "vtag", "vword"],
    run: ["m4prog"],
    // The same programs under a broken pipe (#3844): which writes fail, then the program.
    piped: ["pipemask", "m4prog"],
    floatlit: ["floatlit"],
    intr: ["intrinsic", "f64any", "f64any", "f64any"],
    iintr: ["iintrinsic", "itag1", "vword", "itag", "vword"],
    cintr: ["conversion", "ctype", "ctag", "vword"],
    str: ["sname", "sarity", "sarg", "sarg", "sarg"],
    parse: ["ptried", "ptype", "ptext"],
  },
  // A builtin's index shifts whenever builtins.tsv flags a row above it `fuzz` (#3113): regressions name it.
  names: { call: evalNameList },
};

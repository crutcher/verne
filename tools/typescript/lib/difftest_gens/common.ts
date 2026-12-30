/**
 * What more than one crate's difftest generators use, in TypeScript (#1971; the port of
 * `tools/python/difftest_gens/common.py`, finished in #1995, when the Python copy went): the stream of
 * choices, and the operand generators the crates reach.
 *
 * **The rule of the port.** Each function here was its Python namesake's draw for draw: the same calls
 * of `draw`, in the same order, with the same bounds, so a stream made the same value on both sides
 * and a seed the same cases. `difftest_gens.test.ts` keeps each generator in `GENERATORS` to what the
 * Python copy drew at two seeds (`difftest_gens_testdata/common_gen.txt`, digests), so a change to a
 * draw shows; a deliberate one rewrites that file.
 *
 * Values are bigints: a choice can be up to 2^64 - 1, and an operand any size.
 */
import { atom, COMPARISON, type Filler, Node, PREFIX, source, template, type Tree } from "../jtree.ts";
import { PyRandom } from "../pyrandom.ts";

/** The stream of choices of one case: drawn at random, or replayed from a stream given (Python's `Choices`, before #1995). */
export class Choices {
  /** The most choices a case takes; past it every draw is 0. The same as `crates/rattle/check`'s. */
  static readonly LIMIT = 8192;
  readonly made: bigint[] = [];
  /**
   * A case's focus, which one generator sets and the later ones of the same case read (eval's division
   * focus, #2166; Python keeps it as attributes on the choices): whether it is on, and the tags drawn.
   */
  focus = false;
  tags: bigint[] | null = null;

  constructor(
    readonly given: bigint[] | null = null,
    readonly rng: PyRandom | null = null,
  ) {}

  /** A number from 0 to `top`. A replayed draw takes the next choice, cut to `top`, and past the end 0. */
  draw(top: number | bigint): bigint {
    const t = BigInt(top);
    const i = this.made.length;
    let value: bigint;
    if (i >= Choices.LIMIT) value = 0n;
    else if (this.given !== null) {
      const g = this.given[i];
      value = g === undefined ? 0n : g < t ? g : t;
    } else value = (this.rng as PyRandom).randintBig(0n, t);
    this.made.push(value);
    return value;
  }
}

/** `list[i]` as Python indexes: a negative `i` counts from the end (a replayed stream may hold one). */
export const at = <T>(list: ArrayLike<T>, i: bigint): T => list[Number(i < 0n ? BigInt(list.length) + i : i)] as T;

/** A generator: an operand from choices. */
export type Generator = (c: Choices) => bigint;

/** A generator of several operands drawn together, where one depends on another (`x^n`'s, #793). */
export type OperandsGenerator = (c: Choices) => bigint[];

/**
 * A program's bytes as an operand (Python's `Program(bytes)`, #1657), written two hex digits to a byte
 * (`line`), so that a leading zero byte stays: the `types` driver and oracle read it with `hex_bytes`,
 * where a number's hex would drop it. Each byte must be 0 to 255, or it throws, as Python's `bytes` raises.
 */
export class Program {
  readonly bytes: readonly number[];
  constructor(bytes: readonly number[]) {
    for (const b of bytes) if (!Number.isInteger(b) || b < 0 || b > 255) throw new Error(`ValueError: bytes must be in range(0, 256), not ${b}`);
    this.bytes = bytes;
  }

  /** Two hex digits a byte: Python's `bytes.hex()`. */
  hex(): string {
    return this.bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
  }
}

/** A generator of a program (`types`'s). */
export type ProgramGenerator = (c: Choices) => Program;

/** An operand: a number, written in hex, or a program, written byte by byte. */
export type Operand = bigint | Program;

export const W = 1n << 64n;

/** Whether a sequence goes on. A 0 ends it, so a sequence shrinks by deleting elements. */
export const more = (c: Choices, average: number) => c.draw(average) !== 0n;

/** Edge values of a word, the simplest first. The same as crates/rattle/check's. */
export const EDGES = [0n, 1n, 2n, W - 1n, 1n << 63n, (1n << 63n) - 1n, 1n << 32n, (1n << 32n) - 1n, W - 2n, 10n];

/** Any word, an edge value about half the time. */
export function edgyWord(c: Choices): bigint {
  const pick = c.draw(19);
  if (pick < BigInt(EDGES.length)) return at(EDGES, pick);
  return c.draw(W - 1n);
}

/** One of `choices`, drawn; the first is the simplest. */
export const pick = <T>(c: Choices, choices: readonly T[]): T => at(choices, c.draw(choices.length - 1));

// ---- Julia's operators, one table for every program generator (#605, #749)

export const ARITH = ["+", "-", "*"];
export const DIVIDE = ["÷", "%"];
export const COMPARE = ["==", "!=", "<", "<=", ">", ">="];
export const BITS = ["&", "|"];
export const SHIFTS = ["<<", ">>", ">>>"];
export const LOGIC = ["&&", "||"];
/** What each generator's layer takes: M4's syntax, its evaluator (which has `/` with floats), M5's statements when they run (`===` for tuples). */
export const OPERATORS: Record<string, string[]> = {
  m4expr: [...ARITH, "/", "%", "^", ...COMPARE, ...LOGIC, "÷"],
  m4prog: [...ARITH, ...DIVIDE, ...COMPARE, ...BITS, "⊻", ...SHIFTS, "===", "!==", ...LOGIC, "≤", "≠", "^"],
  m5run: [...ARITH, ...DIVIDE, ...COMPARE, ...BITS, ...LOGIC, "===", "^"],
};
/** The operators of compound assignment (`x += 1`). */
export const ASSIGN_OPS: Record<string, string[]> = {
  m5prog: [...ARITH, "/", "%", "^", ...BITS, "÷"],
  m5run: [...ARITH, ...DIVIDE, ...BITS, "^"],
};

// ---- Operands

/** A natural of a few limbs, or now and then of many, each limb an edge value about half the time. */
export function genNat(c: Choices): bigint {
  // The mix of crates/math/nat/testing's nats(): LONG_ONE_IN 8, LONG_AVERAGE_LIMBS 20, AVERAGE_LIMBS 3, MAX_LIMBS 64.
  const average = c.draw(7) === 7n ? 20 : 3;
  let n = 0n;
  let k = 0n;
  while (k < 64n && more(c, average)) {
    n += edgyWord(c) << (64n * k);
    k++;
  }
  return n;
}

export const genWord: Generator = edgyWord;

/** A signed integer: a sign, then a natural biased to limb edges. */
export function genInt(c: Choices): bigint {
  const negative = c.draw(1) === 1n;
  const n = genNat(c);
  return negative ? -n : n;
}

/** A shift or a bit index: small, or near the edge of a limb. */
export function genShift(c: Choices): bigint {
  if (c.draw(1) === 0n) return c.draw(400);
  const v = 64n * c.draw(5) + c.draw(2) - 1n;
  return v > 0n ? v : 0n;
}

/** A small exponent, so that powers stay a few hundred limbs. */
export const genExponent: Generator = (c) => c.draw(20);

/** Julia's digits, and characters that aren't digits in any base (no space, sign or `_`, which Julia's `parse` reads and `Nat::from_text` doesn't). */
export const TEXT_CHARS = Buffer.from("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz");
export const NOT_DIGITS = Buffer.from("!/:@[`{~");

/** Bytes as one number, big-endian: Python's `int.from_bytes(b, "big")`. */
export const bytesInt = (bytes: Iterable<number>) => [...bytes].reduce((n, b) => (n << 8n) | BigInt(b), 0n);

/** A natural's bytes, big-endian and as few as hold it (none for 0): Python's `n.to_bytes((n.bit_length() + 7) // 8, "big")`. */
export function intBytes(n: bigint): number[] {
  if (n === 0n) return [];
  const h = n.toString(16);
  return [...Buffer.from(h.length % 2 ? `0${h}` : h, "hex")];
}

/** Text of up to 8 characters, mostly digits, as a number whose bytes are the text. */
export function genText(c: Choices): bigint {
  const out: number[] = [];
  for (let i = c.draw(8); i > 0n; i--) {
    if (c.draw(9) === 0n) out.push(at(NOT_DIGITS, c.draw(NOT_DIGITS.length - 1)));
    else out.push(at(TEXT_CHARS, c.draw(TEXT_CHARS.length - 1)));
  }
  return bytesInt(out);
}

/** A base for digits: a common one, or any from 2 to 62. */
export function genBase(c: Choices): bigint {
  if (c.draw(1) === 0n) return at([2n, 10n, 16n, 8n, 36n, 62n], c.draw(5));
  return 2n + c.draw(60);
}

/** A precision in bits: a common one, or any from 1 to 300. */
export function genPrecision(c: Choices): bigint {
  if (c.draw(1) === 0n) return at([1n, 2n, 24n, 53n, 64n, 113n, 128n, 63n, 65n], c.draw(8));
  return 1n + c.draw(299);
}

/**
 * A Float64's bit pattern, by its fields: a sign, an exponent field at its edges (subnormals and zero,
 * the smallest normals, around 1, where integers stop being exact, the largest, and the infinities and
 * NaNs) or anywhere, and digits that are edgy or anywhere.
 */
export function genF64(c: Choices): bigint {
  const sign = c.draw(1);
  const field = c.draw(1) === 0n ? at([0n, 1n, 2n, 1022n, 1023n, 1024n, 1075n, 1076n, 2045n, 2046n, 2047n], c.draw(10)) : c.draw(2047);
  const digits = c.draw(1) === 0n ? pyMod(edgyWord(c), 1n << 52n) : at([0n, 1n, (1n << 52n) - 1n, 1n << 51n], c.draw(3));
  return (sign << 63n) | (field << 52n) | digits;
}

/** Python's `a % b`: the sign of `b` (a replayed stream can make `a` negative). */
export const pyMod = (a: bigint, b: bigint) => ((a % b) + b) % b;

/** A Float64's bit pattern: Python's `struct.unpack("<Q", struct.pack("<d", x))[0]`. */
export function f64Bits(x: number): bigint {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  return view.getBigUint64(0);
}

/**
 * Python's `10.0 ** e`, for the exponents the generators reach (up to 5, and any below). JavaScript's
 * `**` isn't promised correctly rounded; a decimal literal is, and it equals Python's for every `e`
 * from -340 to 22 (Python's differs at 23).
 */
export const tenTo = (e: bigint) => Number(`1e${e}`);

/**
 * A float's bits for printing: any pattern, or a value where Julia's layout changes (10^-6 to 10^8, so
 * plain and exponent forms both), short decimals among them, and whole numbers.
 */
export function genF64Print(c: Choices): bigint {
  const k = c.draw(3);
  if (k === 0n) return genF64Bits(c);
  let x: number;
  if (k === 1n) {
    const m = Number(c.draw(10n ** 6n));
    x = m * tenTo(c.draw(14) - 9n);
  } else if (k === 2n) {
    const m = Number(c.draw(1n << 53n));
    x = m / Number(1n << c.draw(60));
  } else x = Number(c.draw(10n ** 7n));
  if (c.draw(1) !== 0n) x = -x;
  return f64Bits(x);
}

/** A Float64's edge bit patterns: zeros, infinities, NaNs with payloads, subnormals, the extremes, ±1, 2 and 0.5. */
export const F64_EDGES = [
  0n, 1n << 63n, 0x7ff0000000000000n, 0xfff0000000000000n, 0x7ff8000000000000n, 0xfff8000000000000n,
  0x7ff8000000000001n, 0xfff8000000000002n, 0x7ff0000000000001n, 0xfff0000000000003n, 0x7ff7ffffffffffffn,
  0x0000000000000001n, 0x8000000000000001n, 0x000fffffffffffffn, 0x0010000000000000n, 0x7fefffffffffffffn,
  0xffefffffffffffffn, 0x3ff0000000000000n, 0xbff0000000000000n, 0x4000000000000000n, 0x3fe0000000000000n,
];

/**
 * A Float64's bits: zeros, infinities, quiet and signalling NaNs with payloads and either sign,
 * subnormals, the extremes, ±1, or any bits.
 */
export function genF64Bits(c: Choices): bigint {
  if (c.draw(1) !== 0n) return at(F64_EDGES, c.draw(F64_EDGES.length - 1));
  return c.draw(W - 1n);
}

/** A Float64's bits: genF64's fields (the exponent's edges, subnormals, NaN payloads) or genF64Bits' edges and any bits. */
export const genF64Any = (c: Choices): bigint => (c.draw(1) !== 0n ? genF64(c) : genF64Bits(c));

/**
 * An Int64 word where floats stop being exact or Int64 ends: small, 2^53 and its neighbours, ±2^62,
 * ±2^63 and their neighbours; otherwise any edgy word.
 */
export function genIntNear(c: Choices): bigint {
  const k = c.draw(2);
  let v: bigint;
  if (k === 0n) v = c.draw(2000) - 1000n;
  else if (k === 1n) {
    const p53 = 1n << 53n;
    const p62 = 1n << 62n;
    const p63 = 1n << 63n;
    v = at([p53, p53 + 1n, p53 - 1n, -p53 - 1n, p62, -p62, p63 - 1n, -p63, -p63 + 1n], c.draw(8));
  } else return edgyWord(c);
  return pyMod(v, W);
}

/** A string's UTF-8 bytes (`"…".encode()`; ASCII text as `b"…"`). */
export const a = (s: string): number[] => [...Buffer.from(s, "utf8")];

/** A natural's text: Python's `n.to_bytes((n.bit_length() + 7) // 8, "big")`. */
const text = intBytes;

/** `range(n)` for a drawn `n`: none when it is 0 or less (a replayed choice can be negative). */
function times(n: bigint, f: (i: bigint) => void): void {
  for (let i = 0n; i < n; i++) f(i);
}

/**
 * A float literal as Julia writes one, biased to the edges of Float64's and Float32's ranges: decimal
 * (exponent letter e or E, or f for a Float32) or hexadecimal (p), with `_` between some digits, a point,
 * and an exponent near where values overflow or round to zero. Some mantissas are the edges themselves
 * (the largest Float64, half the least subnormal, ...), at their full length.
 */
export function genFloatLiteral(c: Choices): bigint {
  const digits = (alphabet: number[], n: bigint): number[] => {
    const out: number[] = [];
    times(n, (i) => {
      if (i !== 0n && c.draw(9) === 0n) out.push(0x5f);
      out.push(at(alphabet, c.draw(alphabet.length - 1)));
    });
    return out;
  };
  const startsZeroPoint = (b: number[]) => b[0] === 0x30 && b[1] === 0x2e;
  const mantissa = (alphabet: number[], edges: number[][]): number[] => {
    if (c.draw(2) === 0n) return at(edges, c.draw(edges.length - 1));
    let out: number[] = [];
    if (c.draw(4) === 0n) {
      out = a("0.");
      times(c.draw(30), () => out.push(0x30));
    }
    out.push(...digits(alphabet, 1n + c.draw(19)));
    if (!startsZeroPoint(out) && c.draw(1) !== 0n) out.push(0x2e, ...digits(alphabet, c.draw(12)));
    return out;
  };
  const exponent = (edges: bigint[], top: number): number[] => {
    const sign = at([a(""), a("-"), a("+")], c.draw(2));
    const n = c.draw(3) !== 0n ? at(edges, c.draw(edges.length - 1)) + c.draw(4) - 2n : c.draw(top);
    return [...sign, ...a(String(n > 0n ? n : 0n))];
  };
  if (c.draw(2) === 0n) {
    const edges = ["1", "1.8", "1.fffffffffffff8", "1.fffffffffffff", "1.fffffffffffff7", "1.0000000000001", "1.fffffe", "1.ffffff", "1.fffffefffffff", "0.8", "2"].map(a);
    const m = mantissa(a("0123456789abcdef"), edges);
    const e = exponent([0n, 126n, 128n, 149n, 150n, 151n, 1022n, 1024n, 1074n, 1075n, 1076n, 1077n], 3000);
    return bytesInt([...a("0x"), ...m, ...a("p"), ...e]);
  }
  const edges = [
    "1.7976931348623157",
    "1.7976931348623158",
    "1.797693134862315807937",
    "1.7976931348623159",
    "2.4703282292062327",
    "2.4703282292062328",
    "2.470328229206232720882",
    "4.9406564584124654",
    "3.4028235",
    "3.40282357",
    "1.4012984643",
    "7.006492321624085",
    "7.0064923216240862",
    "1",
  ].map(a);
  const out = mantissa(a("0123456789"), edges);
  if (c.draw(4) !== 0n) {
    const letter = at([a("e"), a("E"), a("f")], c.draw(2));
    out.push(...letter, ...exponent([38n, 39n, 45n, 46n, 50n, 307n, 308n, 309n, 310n, 323n, 324n, 325n, 330n, 400n], 1000));
  }
  return bytesInt(out);
}

const ESCAPE_PIECES = [
  a("a"), a("Z"), a(" "), a("\r\n"), a("\r"), a("\n"), a("\u00e9"), a("\u2200"), a("\\"), a("\\n"), a("\\t"),
  a("\\e"), a("\\q"), a("\\$"), a('\\"'), a("\\x"), a("\\u"), a("\\U"), a("\\0"), a("\\3"), a("\\7"), a("\\8"), a("{"),
];
const HEXES = a("0123456789abcdefABCDEFg");

/**
 * The inside of a string literal, biased to escapes: plain bytes, `\r\n` and `\r`, one-letter escapes
 * good and bad, `\x`, `\u` and `\U` with too few, enough or too many hex digits (some out of Unicode's
 * range), octal escapes up to and past 255, multi-byte UTF-8, and a `\` at the end.
 */
export function genEscapeText(c: Choices): bigint {
  const out: number[] = [];
  times(c.draw(8), () => {
    out.push(...at(ESCAPE_PIECES, c.draw(ESCAPE_PIECES.length - 1)));
    times(c.draw(1) !== 0n ? c.draw(9) : 0n, () => out.push(at(HEXES, c.draw(HEXES.length - 1))));
  });
  return bytesInt(out);
}

const CHAR_POINTS = [
  7, 8, 9, 10, 11, 12, 13, 27, 31, 32, 39, 65, 92, 126, 127, 0x80, 0x85, 0xa0, 0xad, 0xe9, 0x378, 0x200b, 0x2028, 0x2200, 0xe000, 0xfeff, 0xfffd,
  0xffff, 0x10000, 0x1f600, 0xe0001, 0x10ffff,
].map(BigInt);
const BAD_UTF8 = [
  [0xc0, 0x80], [0xc1, 0xbf], [0xe0, 0x80, 0x80], [0xed, 0xa0, 0x80], [0xf4, 0x90, 0x80, 0x80], [0xf8, 0x88, 0x80, 0x80, 0x80],
  [0x80], [0xbf], [0xc3], [0xe2, 0x88], [0xf0, 0x9f, 0x98], [0xff],
];
const CHAR_TAILS = [a("a"), [0x80], [0xc3], a("'")];

/**
 * A character's bytes, as an error token starts with one, then maybe a byte more: control characters and
 * the ones `repr` names (`\e`, `'`, `\`; not NUL, which a text can't start with here), printable ASCII,
 * code points across Unicode (unassigned, private use, format characters, the last one), and bad UTF-8:
 * overlong forms, surrogates, past U+10FFFF, a lone continuation, and a lead cut short.
 */
export function genCharText(c: Choices): bigint {
  const k = c.draw(3);
  let out: number[];
  if (k === 0n) out = at(BAD_UTF8, c.draw(BAD_UTF8.length - 1));
  else {
    let p = k === 1n ? at(CHAR_POINTS, c.draw(CHAR_POINTS.length - 1)) : c.draw(0x10ffff);
    if ((0xd800n <= p && p <= 0xdfffn) || p === 0n) p = 0xfffdn;
    out = a(String.fromCodePoint(Number(p)));
  }
  if (c.draw(2) === 0n) out = [...out, ...at(CHAR_TAILS, c.draw(3))];
  return bytesInt(out);
}

const hex2 = (b: number | bigint) => b.toString(16).padStart(2, "0");
/** `\x` escapes for each byte. */
const hexEscapes = (bs: readonly (number | bigint)[]): number[] => a(bs.map((b) => `\\x${hex2(b)}`).join(""));
const X_FORMS = [
  a("A"), [0xc3, 0xa9], [0xe2, 0x88, 0x80], [0xf0, 0x9f, 0x98, 0x80], [0xc0, 0x80], [0xe0, 0x80], [0xe0, 0x80, 0x80], [0xed, 0xa0, 0x80],
  [0xf4, 0x90, 0x80, 0x80], [0xf8, 0x88], [0xff], [0x80], [0x80, 0x80], [0xc3], [0xf0, 0x9f, 0x98],
];
const CHAR_POINTS_U = [0n, 0x41n, 0x7fn, 0x80n, 0xe9n, 0x7ffn, 0x800n, 0xd7ffn, 0xd800n, 0xdfffn, 0xe000n, 0xffffn, 0x10000n, 0x10ffffn, 0x110000n, 0xffffffffn];
const CHAR_ESCAPES = [
  a("\\n"), a("\\t"), a("\\0"), a("\\7"), a("\\377"), a("\\400"), a("\\'"), a("\\\\"), a("\\q"), a("\\"), a("\\x"),
  a("\\xg"), a("\\u"), a("\\U110000"), a("a"), a("\u00e9"),
];
const CHAR_MORE = [a("a"), a("\\n"), a("\\x80"), [0x80], a("\\")];

/**
 * The text between a character literal's quotes (#70): a character's bytes (`genCharText`), or escapes that
 * make one: `\x` bytes that form a character, an overlong or cut-short one, or more than one; `\u` and
 * `\U` across Unicode, surrogates and past U+10FFFF; octal; one-letter escapes good and bad; and sometimes
 * a byte or an escape more, which makes it more than one.
 */
export function genCharLiteral(c: Choices): bigint {
  const k = c.draw(5);
  let out: number[];
  if (k === 0n) out = intBytes(genCharText(c));
  // As `\x` escapes: whole characters, overlong, surrogate, past U+10FFFF, cut short, lone.
  else if (k === 1n) out = hexEscapes(at(X_FORMS, c.draw(X_FORMS.length - 1)));
  else if (k === 2n) {
    const bs: bigint[] = [];
    for (let i = 1n + c.draw(4); i > 0n; i--) bs.push(c.draw(255));
    out = hexEscapes(bs);
  } else if (k === 3n) {
    // Python builds the list, its last entry a draw, before it draws the index.
    const p = at([...CHAR_POINTS_U, c.draw(0x10ffff)], c.draw(16));
    const digits = a(p.toString(16));
    if (p <= 0xffffn && c.draw(1) !== 0n) out = [...a("\\u"), ...digits.slice(0, 4)];
    else out = [...a("\\U"), ...digits.slice(0, 8)];
  } else out = at(CHAR_ESCAPES, c.draw(15));
  if (c.draw(3) === 0n) out = [...out, ...at(CHAR_MORE, c.draw(4))];
  return bytesInt(out);
}

const CHAR_BODIES = [a("a"), a("\\n"), a("\\x41"), a("\\u2200"), a("\\q"), a("ab"), a("\\777"), a("\u00e9"), a("\\U110000"), a("")];
const SIGNS = [a(""), a(""), a("-"), a("+"), a("\u2212")];
const ERROR_TOKENS = [a("\u200b"), a("\u00a0"), [0xff], [0xed, 0xa0, 0x80], [0xf5, 0x80, 0x80, 0x80], a("\u2603"), [0x80]];
const ODD_FORMS = [a("x**y"), a("1.+2"), a("0x1.8"), a("2.x"), a("#= open"), a("x = 1"), a("f(x, 2)"), a("[1, 2]"), a('"a\u202a"'), a('"\u202c\u202a"'), a("#= \u2067 =#")];
const PLAIN = [a("x"), a("y"), a("f("), a(")"), a("+"), a("="), a("1"), a("begin"), a("end")];
const SEPARATORS = [a(" "), a("\n"), a("; "), a(", ")];

/**
 * A few lines of Julia dense with what validate_tokens checks: strings and characters with escapes (good
 * and bad, and characters of several), float literals at the range edges, and error tokens (invisible and
 * unknown characters, invalid UTF-8, `**`, `1.+2`, a hex float without `p`, an unterminated comment,
 * unbalanced bidirectional formatting), among names, calls and assignments.
 */
export function genSourceText(c: Choices): bigint {
  const item = (): number[] => {
    const k = c.draw(9);
    if (k === 0n) return [0x22, ...text(genEscapeText(c)), 0x22];
    if (k === 1n) return [0x27, ...at(CHAR_BODIES, c.draw(9)), 0x27];
    if (k === 2n) {
      // A sign before a number is glued onto it, and its value reads past the sign.
      const sign = at(SIGNS, c.draw(4));
      return [...sign, ...(c.draw(1) !== 0n ? text(genFloatLiteral(c)) : a(String(c.draw(99))))];
    }
    if (k === 3n) return at(ERROR_TOKENS, c.draw(6));
    // Last, bidirectional controls (#43): an unbalanced chunk, a balanced one, an unbalanced block comment.
    if (k === 4n) return at(ODD_FORMS, c.draw(10));
    return at(PLAIN, c.draw(8));
  };
  const out: number[] = [];
  times(1n + c.draw(5), (i) => {
    if (i !== 0n) out.push(...at(SEPARATORS, c.draw(3)));
    out.push(...item());
  });
  return bytesInt(out);
}

// ---- Programs as trees (#746): jtree's templates, printed with a layout drawn from the same stream
//
// `genM4Program`, `genM5RunProgram` and `genDefRunProgram` build trees. The printer brackets them, so no
// generator has to know what binds tighter or which operators would lex as one.

/** A number from 0 to `top`, as the printer and the trees take it. */
const d = (c: Choices, top: number): number => Number(c.draw(top));

/**
 * Where tests see each program's tree before it is printed (`difftest_programs.test.ts`): `watch.tree`,
 * when set, is called with it. Unset, it costs nothing and changes no draw.
 */
export const watch: { tree: ((tree: Tree) => void) | null } = { tree: null };

/**
 * The program of these statements, printed: each on a line of its own, or after a `;`. A docstring
 * (#2076) always starts a line, which is where Julia reads one.
 */
export function program(c: Choices, statements: Tree[]): bigint {
  const lines: Tree[][] = [];
  for (const s of statements) {
    const last = lines[lines.length - 1];
    // `lines and not doc and c.draw(1)`: the draw only after a first line, and never for a docstring.
    if (last !== undefined && !(s instanceof Node && s.head === "doc") && d(c, 1)) last.push(s);
    else lines.push([s]);
  }
  const tree = new Node("toplevel", lines.map((x) => (x.length === 1 ? (x[0] as Tree) : new Node("toplevel-;", x))));
  watch.tree?.(tree);
  return bytesInt(Buffer.from(source(tree, (top) => d(c, top)), "utf8"));
}

/**
 * Operands and the comparisons between them, `[a, "<", b]`. Julia reads `a < b == c` as one chain, so an
 * operand that is a comparison mostly joins this one, and is now and then bracketed: chains grow as deep
 * as the expression does. A comparison with a tuple stays apart, since in a chain the tuple would meet
 * the next operator too.
 */
export function comparison(c: Choices, parts: (Tree | string)[]): Tree {
  const row: (Tree | string)[] = [];
  for (const x of parts) {
    const joins = x instanceof Node && (x.head === "comparison" || (x.head === "call-i" && COMPARISON.has((x.children[1] as { text: string }).text)));
    if (joins && !x.children.some((y) => y instanceof Node && y.head.startsWith("tuple")) && d(c, 3) !== 3) row.push(...x.children);
    else row.push(x);
  }
  return template(row.length === 3 ? "(call-i ?x...)" : "(comparison ?x...)").fill(null, { x: row });
}

/**
 * A power's right side (#940): a number, a name, or a sum. Never a negative literal, bare or in brackets:
 * Julia gives `x^-1` a method of its own, `Base.literal_pow`, which Verne runs only for some powers yet
 * (#940, #793).
 */
export function exponent(c: Choices, name: () => Tree, operand: () => Tree): Tree {
  const k = d(c, 2);
  return k === 0 ? atom(String(c.draw(70))) : k === 1 ? name() : template("(call-i 0 + ?a)").fill(null, { a: operand() });
}

/**
 * `operand() op operand()`; more operands of a `+` or `*` now and then, which are one node in Julia's
 * tree (`a + b + c`); and chains of comparisons (`comparison`). `name()` makes a name for `^`'s right side
 * (`exponent`), so a generator with `^` gives it.
 */
export function infix(c: Choices, op: string, operand: () => Tree, name: (() => Tree) | null = null): Tree {
  if (LOGIC.includes(op)) return template(`(${op} ?a:x ?b:x)`).fill(() => operand());
  if (COMPARISON.has(op)) {
    const a = operand();
    return comparison(c, [a, op, operand()]);
  }
  if (op === "^") {
    const a = operand();
    return template("(call-i ?a ^ ?n)").fill(null, { a, n: exponent(c, name as () => Tree, operand) });
  }
  const operands = [operand(), operand()];
  while ((op === "+" || op === "*") && d(c, 5) === 5) operands.push(operand());
  return template("(call-i ?a ?op ?rest...)").fill(null, { a: operands[0] as Tree, op, rest: operands.slice(1) });
}

/** `f(args...)`: a prefix call when that is what Julia reads, as in `+(a)`. */
export function call(f: string, args: Tree[]): Tree {
  const head = PREFIX.has(f) && args.length === 1 ? "call-pre" : "call";
  return template(`(${head} ?f ?args...)`).fill(null, { f, args });
}

/** Whether a tree is an assignment. As a call's argument it would be a keyword argument (#307). */
export const assigns = (tree: Tree): tree is Node => tree instanceof Node && tree.head === "=";

/** A leaf's text (Python's `tree.text`, on a tree known to be a leaf). */
const leafText = (t: Tree | undefined): string => (t as { text: string }).text;

/**
 * Programs for M4's evaluator (#286): statements, as `;` or line breaks, of Int64, Bool and `nothing`
 * expressions over the builtins `eval` has, globals `x` and `y` (and `z`, never set), comparison chains,
 * `&&`, `||`, `begin` blocks, and `print` and `println`; half of them with floats, `/` and the
 * conversions. No wide literals or other functions: those are Unsupported, by design (#293).
 */
export function genM4Program(c: Choices): bigint {
  let ops = OPERATORS.m4prog as string[];
  // Not `&(..)`: Julia reads it as the old `ccall` address syntax, an error.
  let calls = ["div", "rem", "mod", "fld", "cld", "xor", "println", "print", "+", "*", "|"];
  // Half the programs have floats, `/` and the conversions.
  const withFloats = d(c, 1) === 1;
  if (withFloats) {
    ops = [...ops, "/"];
    calls = [...calls, "Float64", "Int64", "Bool"];
  }

  const literal = (): string => {
    const k = d(c, withFloats ? 11 : 8);
    if (k >= 9) return choose(c, ["1.5", "0.1", "5.0e-5", "1.0e300", "-0.0", "3.0"]);
    // A bigint's text: a replayed choice can be far from 0, past a Number's exact integers.
    if (k < 7) return String(c.draw(20));
    return ["9223372036854775807", "-9223372036854775808", "4611686018427387904"][k - 7] as string;
  };

  // Each `fill` below takes its given values first (drawn before the holes it makes), then makes the rest.
  const expr = (depth: number): Tree => {
    const k = depth > 0 ? d(c, 10) : d(c, 2);
    const make = (): Filler => expr(depth - 1);
    if (k === 0) return atom(literal());
    if (k === 1) return atom(choose(c, ["x", "y", "x", "y", "x", "y", "true", "z"]));
    if (k === 2) return atom(choose(c, ["true", "false", "nothing"]));
    if (k === 3 || k === 4 || k === 5) return infix(c, choose(c, ops), () => expr(depth - 1), () => atom("x"));
    if (k === 6) return template("(call-pre ?op ?a:expr)").fill(make, { op: choose(c, ["-", "!", "~", "+"]) });
    if (k === 7) return template(choose(c, ["?a:expr", "(block-p ?a:expr)", "(block-p ?a:expr ?b:expr)"])).fill(make);
    if (k === 8) {
      const f = choose(c, calls);
      return call(f, args(depth - 1));
    }
    if (k === 9) {
      const a = expr(depth - 1);
      const b = expr(depth - 1);
      return comparison(c, [a, "<", b, "<=", expr(depth - 1)]);
    }
    return template("(= ?x ?a:expr)").fill(make, { x: choose(c, ["x", "y"]) });
  };

  /**
   * Up to three arguments, now and then a keyword one (#307), which no builtin takes. Each name once in a
   * call, since a repeated one is an error in Julia's lowering: an assignment that would repeat one is in
   * a block.
   */
  const args = (depth: number): Tree[] => {
    const names = ["x", "y"];
    const out: Tree[] = [];
    for (let i = d(c, 3); i > 0; i--) {
      let a = expr(depth);
      if (assigns(a)) {
        const at = names.indexOf(leafText(a.children[0]));
        if (at >= 0) names.splice(at, 1);
        else a = template("(block-p ?a)").fill(null, { a });
      } else if (names.length && d(c, 9) === 0) a = template("(= ?x ?a)").fill(null, { x: names.pop() as string, a });
      out.push(a);
    }
    return out;
  };

  const statement = (): Tree => {
    const k = d(c, 5);
    if (k < 2) {
      const x = choose(c, ["x", "y"]);
      return template("(= ?x ?a)").fill(null, { x, a: expr(d(c, 3)) });
    }
    if (k === 2) return call("println", args(d(c, 2)));
    if (k === 3) {
      const body: Tree[] = [];
      for (let i = 1 + d(c, 1); i > 0; i--) body.push(statement());
      return template("(block ?body...)").fill(null, { body });
    }
    return expr(d(c, 3));
  };

  // Most programs set `x` and `y` first, so that fewer stop at an UndefVarError.
  const first: Tree[] = [];
  if (d(c, 3) !== 0) {
    first.push(template("(= x ?a)").fill(null, { a: literal() }));
    // `pick(c, ["true", "false", literal()])`: the list's literal draws before the pick.
    const y = literal();
    first.push(template("(= y ?a)").fill(null, { a: choose(c, ["true", "false", y]) }));
  }
  const statements = [...first];
  for (let i = 1 + d(c, 4); i > 0; i--) statements.push(statement());
  return program(c, statements);
}

// ---- Programs as text, for ast's conversion (#296, #332, #656): M4's expressions and M5's statements,
// definitions, arguments, the rewrites of calls, names, generators and arrays, each built as text.
//
// These draw as Python does exactly, and Python builds a list's every entry before it draws the index
// (`[name(), name() + "'"][c.draw(1)]` draws two names first), so each such list is built whole here too,
// and indexed by `ix`, which raises where Python's indexing does.

/** `list[i]` as Python indexes, raising as Python does past either end (a replayed choice can be negative). */
export function ix<T>(list: readonly T[], i: bigint): T {
  const n = BigInt(list.length);
  if (i < -n || i >= n) throw new Error("IndexError: list index out of range");
  return list[Number(i < 0n ? n + i : i)] as T;
}

/** One of `choices`, drawn, raising past either end as Python's `pick` does. */
export const choose = <T>(c: Choices, choices: readonly T[]): T => ix(choices, c.draw(choices.length - 1));

/** `count` drawn values of `f`, joined by `sep`: Python's `sep.join(f() for _ in range(count))`. */
export function joined(count: bigint, sep: string, f: () => string): string {
  const out: string[] = [];
  for (let i = 0n; i < count; i++) out.push(f());
  return out.join(sep);
}

/** `text * n`, as Python repeats a string (none for `n` of 0 or less). */
const repeated = (text: string, n: bigint): string => (n > 0n ? text.repeat(Number(n)) : "");

/** Python's `hex`, `oct` and `bin` of an integer: the prefix after any sign. */
const radix = (n: bigint, prefix: string, base: number): string => (n < 0n ? `-${prefix}${(-n).toString(base)}` : `${prefix}${n.toString(base)}`);

/** Text's UTF-8 bytes as one number (Python's `int.from_bytes(text, "big")`). */
export const textInt = (s: string): bigint => bytesInt(a(s));

/** One of M4's expressions, nested `depth` deep. */
export function m4Expr(c: Choices, depth: bigint): string {
  const expr = (dd: bigint) => m4Expr(c, dd);
  const k = depth > 0n ? c.draw(9) : c.draw(3);
  if (k === 0n) {
    // Decimal most often; hex, octal and binary (#308) now and then.
    const n = c.draw(1000);
    // Within 64 bits: Julia makes a wider one a `@uint128_str` macro call, which ast doesn't (#293).
    return ix([String(n), String(n), String(n), radix(n, "0x", 16), radix(n, "0o", 8), radix(n, "0b", 2), radix(n * 2n ** 50n, "0x", 16)], c.draw(6));
  }
  if (k === 1n) return ix(["x", "y", "zz", "f"], c.draw(3));
  if (k === 2n) return ix(["true", "false", "nothing"], c.draw(2));
  if (k === 3n || k === 4n) {
    const op = choose(c, OPERATORS.m4expr as string[]);
    const sp = c.draw(1) !== 0n ? " " : "";
    return expr(depth - 1n) + sp + op + sp + expr(depth - 1n);
  }
  // In parentheses: `+` then `+(x;)` would lex as the `++` operator's call.
  if (k === 5n) return `(${ix(["-", "!", "+"], c.draw(2))}${expr(depth - 1n)})`;
  if (k === 6n) {
    // Parentheses, and now and then a block in them, `(a; b)`, whose parse holds a TOMBSTONE (#308).
    const inner = joined(BigInt(ix([1, 1, 1, 2, 3], c.draw(4))), "; ", () => expr(depth - 1n));
    return `(${inner}${c.draw(7) === 0n ? ";" : ""})`;
  }
  if (k === 7n) {
    // Arguments, now and then a keyword one, bare or in parentheses (`kw` in Julia's Expr, #307).
    const argument = (): string => {
      if (c.draw(4) === 0n) {
        const kw = `${ix(["x", "y"], c.draw(1))} = ${expr(depth - 1n)}`;
        return c.draw(1) !== 0n ? `(${kw})` : kw;
      }
      return expr(depth - 1n);
    };
    const positional = joined(c.draw(3), ", ", argument);
    if (c.draw(4) === 0n) {
      // Parameters after a `;` (#327): Julia's Expr has them second, `kw` inside.
      const all = [`x = ${expr(depth - 1n)}`, expr(depth - 1n), `y = ${expr(depth - 1n)}`];
      return `f(${positional}; ${pySliceTo(all, 1n + c.draw(2)).join(", ")})`;
    }
    return `f(${positional})`;
  }
  const first = expr(depth - 1n);
  const second = expr(depth - 1n);
  return `${first} < ${second} <= ${expr(depth - 1n)}`;
}

/** `list[:stop]`, as Python slices: a negative `stop` counts from the end. */
export function pySliceTo<T>(list: readonly T[], stop: bigint): T[] {
  const n = BigInt(list.length);
  let s = stop < 0n ? stop + n : stop;
  if (s < 0n) s = 0n;
  if (s > n) s = n;
  return list.slice(0, Number(s));
}

/**
 * M4's expressions (#23, #284): integers (decimal, hex, octal, binary), names, `true`, `false`, `nothing`,
 * arithmetic, comparisons and their chains, `!`, unary minus, `&&`, `||`, parentheses and blocks in them,
 * calls and assignment, as statements separated by `;` or a line break. Floats wait for the evaluator's
 * rounding (#289).
 */
export function genM4Expr(c: Choices): bigint {
  let out = "";
  for (let i = 0n, n = 1n + c.draw(2); i < n; i++) {
    if (i !== 0n) out += ix(["; ", "\n"], c.draw(1));
    if (c.draw(3) === 0n) out += `${ix(["x", "y"], c.draw(1))} = `;
    out += m4Expr(c, c.draw(4));
  }
  return textInt(out);
}

/**
 * M5's statements (#332) around M4's expressions: `if`/`elseif`/`else`, `?:`, `while`, `for` (with `=`,
 * `in` or `∈`, and several iterations), `let`, `begin`, compound assignment, `local`, `global`, `break`
 * and `continue`, nested, separated by `;` or line breaks. Half are M4's programs, as before.
 */
export function genM5Program(c: Choices): bigint {
  if (c.draw(1) !== 0n) return genM4Expr(c);
  const name = () => ix(["x", "y", "i", "zz"], c.draw(3));
  const expr = () => m4Expr(c, c.draw(2));
  // `[a, b][c.draw(1)]`: both are built before the draw.
  const nameOrSet = () => {
    const both = [name(), `${name()} = ${expr()}`];
    return ix(both, c.draw(1));
  };

  const block = (depth: bigint): string => {
    const sep = ix(["; ", "\n"], c.draw(1));
    return c.draw(5) !== 0n ? joined(c.draw(2), sep, () => stmt(depth)) : "";
  };

  const stmt = (depth: bigint): string => {
    const k = depth > 0n ? c.draw(12) : 0n;
    if (k <= 1n) return expr();
    if (k === 2n) {
      let s = `if ${expr()}\n${block(depth - 1n)}`;
      for (let i = 0n, n = c.draw(1) !== 0n ? c.draw(2) : 0n; i < n; i++) s += `\nelseif ${expr()}\n${block(depth - 1n)}`;
      if (c.draw(1) !== 0n) s += `\nelse\n${block(depth - 1n)}`;
      return `${s}\nend`;
    }
    if (k === 3n) {
      const a = expr();
      const b = expr();
      return `(${a} ? ${b} : ${expr()})`;
    }
    if (k === 4n) {
      const cond = expr();
      return `while ${cond}\n${block(depth - 1n)}\nend`;
    }
    if (k === 5n) {
      const spec = () => {
        const n = name();
        const how = ix([" = ", " in ", " \u2208 "], c.draw(2));
        return n + how + expr();
      };
      const specs = joined(c.draw(3) === 0n ? 2n : 1n, ", ", spec);
      return `for ${specs}\n${block(depth - 1n)}\nend`;
    }
    if (k === 6n) {
      const binds = joined(c.draw(2), ", ", nameOrSet);
      return `let ${binds}\n${block(depth - 1n)}\nend`;
    }
    if (k === 7n) return `begin\n${block(depth - 1n)}\nend`;
    if (k === 8n) {
      const op = choose(c, ASSIGN_OPS.m5prog as string[]);
      const n = name();
      return `${n} ${op}= ${expr()}`;
    }
    if (k === 9n) {
      const word = ix(["local ", "global "], c.draw(1));
      return word + joined(1n + c.draw(1), ", ", nameOrSet);
    }
    if (k === 10n) return ix(["break", "continue"], c.draw(1));
    const n = name();
    return `${n} = ${expr()}`;
  };

  const sep = ix(["; ", "\n"], c.draw(1));
  return textInt(joined(1n + c.draw(2), sep, () => stmt(1n + c.draw(2))));
}

/**
 * Function definitions (#656), for ast's conversion: `function f(args) body end`, the short form
 * `f(args) = body` (whose body JuliaSyntax wraps in a block unless it is one), `function f end`, with
 * arguments plain or annotated (`x::Int`), a return type, `return` with a value or alone (`(return
 * nothing)`, #296 layer 6), and calls; the bodies M4's expressions or M5's statements. And type
 * definitions (#740): `abstract type`, with and without a supertype, and `struct` and `mutable struct`,
 * with fields plain or typed, on one line or several, some with docstrings (spliced, layer 6). A
 * definition may have a docstring (`Core.@doc`'s call, layer 6).
 */
export function genDefProgram(c: Choices): bigint {
  const fname = () => ix(["f", "g", "+", "h2"], c.draw(3));
  const arg = () => ix(["x", "y", "x::Int", "y::Any", "z::T"], c.draw(4));
  const expr = () => m4Expr(c, c.draw(2));

  const sig = (): string => {
    const name = fname();
    const head = name === "+" && c.draw(1) !== 0n ? `(${name})` : name;
    const s = `${head}(${joined(c.draw(3), ", ", arg)})`;
    return c.draw(3) === 0n ? `${s}::Int` : s;
  };

  const body = (): string => {
    const k = c.draw(4);
    if (k === 4n) return ix(["return", "x; return"], c.draw(1));
    if (k === 0n) return `return ${expr()}`;
    if (k === 1n) {
      const e = expr();
      return `begin ${e}; ${expr()} end`;
    }
    if (k === 2n) {
      const e = expr();
      return `(${e}; ${expr()})`;
    }
    return expr();
  };

  const typedef = (): string => {
    const t = ix(["S", "P", "Shape", "Shape"], c.draw(3));
    const sup = ix(["", " <: Any", " <: Integer", " <: S"], c.draw(3));
    if (c.draw(1) === 0n) return `abstract type ${t}${sup} end`;
    const word = ix(["struct ", "mutable struct "], c.draw(1));
    const fsep = ix(["; ", "\n"], c.draw(1));
    // A docstring before a field needs a newline after it.
    const doc = () => (fsep === "\n" ? ix(["", '"doc"\n', '"""\n  d\n  """\n', '"d $x"\n'], c.draw(3)) : "");
    const field = () => {
      const d0 = doc();
      return d0 + ix(["a", "b::Int", "c::T", "d::Any"], c.draw(3));
    };
    return `${word}${t}${sup}${joined(c.draw(2), "", () => fsep + field())}${fsep}end`;
  };

  const stmt = (): string => {
    const k = c.draw(6);
    if (k === 6n) {
      // A docstring before a definition: `Core.@doc`'s call on both.
      const doc = ix(['"doc"\n', '"doc" ', '"""\ndoc\n"""\n'], c.draw(2));
      const what = ix([typedef, () => `${sig()} = ${body()}`, () => fname()], c.draw(2));
      return doc + what();
    }
    if (k === 4n) return typedef();
    if (k === 0n) {
      const s = sig();
      return `function ${s}\n${body()}\nend`;
    }
    if (k === 1n) {
      const s = sig();
      return `function ${s} ${body()} end`;
    }
    if (k === 2n) {
      const s = sig();
      return `${s} = ${body()}`;
    }
    if (k === 3n) return `function ${fname()} end`;
    const f = fname();
    return `${f}(${joined(c.draw(2), ", ", expr)})`;
  };

  const sep = ix(["; ", "\n"], c.draw(1));
  return textInt(joined(1n + c.draw(2), sep, stmt));
}

/** A name of ast's programs: `a`, `b`, `x` or `y1`. */
const astName = (c: Choices) => ix(["a", "b", "x", "y1"], c.draw(3));

/**
 * Arguments fixed by their head's row (#296 layer 2), for ast's conversion: calls, `ref`, `curly`,
 * `tuple`, `vect` and `braces`, with `=` arguments (bare and in parentheses), and `parameters` after one
 * `;` or several (JuliaSyntax nests them from the end).
 */
export function genArgsProgram(c: Choices): bigint {
  const name = () => astName(c);

  const atom = (): string => {
    const k = c.draw(4);
    if (k === 4n) return `g(${name()})`;
    return ix([name(), "1", "2.5", "(x + 1)"], k);
  };

  const arg = (): string => {
    const k = c.draw(4);
    if (k === 3n) {
      const n = name();
      return `${n} = ${atom()}`;
    }
    if (k === 4n) {
      const n = name();
      return `(${n}=${atom()})`;
    }
    return atom();
  };

  const params = (): string => joined(c.draw(2), "", () => `; ${joined(c.draw(2), ", ", arg)}`);

  const stmt = (): string => {
    let pos = joined(c.draw(3), ", ", arg);
    const k = c.draw(5);
    if (k === 0n) return `f(${pos}${params()})`;
    // A `;` in brackets after a name makes a `typed_vcat`, so `ref` has no `parameters`.
    if (k === 1n) return `${name()}[${pos}]`;
    if (k === 2n) return `T{${pos}${params()}}`;
    if (k === 3n) {
      const comma = pos && c.draw(1) !== 0n ? "," : "";
      return `(${pos}${comma}${params()})`;
    }
    // `[;]` and `[; x]` are `ncat`s (layer 5), so `vect` and `braces` have an argument first.
    pos = pos || atom();
    if (k === 4n) return `[${pos}${params()}]`;
    return `{${pos}${params()}}`;
  };

  const sep = ix(["; ", "\n"], c.draw(1));
  return textInt(joined(1n + c.draw(2), sep, stmt));
}

/**
 * The rewrites of calls (#296 layer 3), for ast's conversion: a prefix `dotcall` (`f.(x; k=1)`) and an
 * operator's (`x .+ y`, `.!x`), postfix `'` and `'ᵀ`, juxtaposition (`2x`), `.op=`, comparisons with
 * dotted operators, a one-argument `.` first in a call or `curly` (in parentheses or not) and elsewhere,
 * and `do` blocks after calls, with `parameters` and nested in another call; and `QuoteNode`s (layer 6):
 * `a.b`'s name, also called (`f.a(x)`) or quoted already (`x.:y`), and quotes of names, literals,
 * expressions and dotted operators, coalesced (`:(.=)`, `:.+`) or not (`:(.+)`).
 */
export function genCallProgram(c: Choices): bigint {
  const name = () => astName(c);
  const dotOp = () => ix(["+", "*", "-", "==", "<", "|>", "\\", "^"], c.draw(7));

  const atom = (): string => {
    const k = c.draw(5);
    if (k === 4n) return `g(${name()})`;
    if (k === 5n) return `(${name()} + 1)`;
    const n = name();
    return ix([n, "1", "2.5", `${name()}'`], k);
  };

  const args = (): string => {
    const pos: string[] = [];
    for (let i = 0n, n = c.draw(2); i < n; i++) pos.push(atom());
    if (c.draw(2) === 0n) {
      const n = name();
      pos.push(`${n}=${atom()}`);
    }
    let text = pos.join(", ");
    if (c.draw(2) === 0n) {
      const n = name();
      text += `; ${n}=${atom()}`;
    }
    return text;
  };

  const doBlock = (): string => {
    const n1 = name();
    const n2 = name();
    const n3 = name();
    const n4 = name();
    const n5 = name();
    const params = ix(["", ` ${n1}`, ` ${n2}, ${n3}`, ` (${n4}, ${n5})`], c.draw(3));
    return ` do${params}\n ${atom()}\nend`;
  };

  const quoted = (): string => {
    const k = c.draw(3);
    if (k === 0n) return ix(["a.b", "a.b.c", "x.:y", "x.:(.+)", "x.:(.=)", "a.$b", 'a."b"', "A.B.y1"], c.draw(7));
    if (k === 1n) {
      const a1 = name();
      const a2 = name();
      return `${a1}.${a2}(${args()})`;
    }
    if (k === 2n) {
      const n1 = name();
      const n2 = name();
      const n3 = name();
      const n4 = name();
      const at1 = atom();
      return `:${ix([n1, "1", "2.5", "true", `(${n2})`, `(${n3}.b)`, `(:${n4})`, '"s"', "'c'", `(${at1} + 1)`], c.draw(9))}`;
    }
    // A dotted operator: a syntactic one's (`.=`, `.&&`) is coalesced, in parentheses too.
    const op = ix(["=", "&&", "||", ":=", "+", "-", "~", "==", "::"], c.draw(8));
    return ix([`:(.${op})`, `:.${op}`, `f(:(.${op}))`, `:(.${op})(1)`], c.draw(3));
  };

  const expr = (): string => {
    const k = c.draw(13);
    if (k === 12n) return quoted();
    if (k === 0n) return `f.(${args()})`;
    if (k === 1n) {
      const x = atom();
      const op = dotOp();
      return `${x} .${op} ${atom()}`;
    }
    if (k === 2n) {
      const op = ix([".!", ".-", ".+", ".\u221a"], c.draw(3));
      return op + atom();
    }
    if (k === 3n) {
      // `'ᵀ` is a postfix operator other than the adjoint.
      const x = atom();
      return x + ix(["'", "''", "'\u1d40"], c.draw(2));
    }
    if (k === 4n) {
      const coef = ix(["2", "3"], c.draw(1));
      const n1 = name();
      const n2 = name();
      const n3 = name();
      const n4 = name();
      return coef + ix([n1, `(${n2} + 1)`, `${n3}'`, `${n4}^2`], c.draw(3));
    }
    if (k === 5n) {
      const n1 = name();
      const n2 = name();
      const lhs = ix([n1, `${n2}[1]`], c.draw(1));
      const op = ix(["+", "*", "-", "^"], c.draw(3));
      return `${lhs} .${op}= ${atom()}`;
    }
    if (k === 6n) {
      const ops = ["<", ".<", "==", ".==", "<=", ".!="];
      const x = atom();
      return x + joined(1n + c.draw(2), "", () => {
        const op = ix(ops, c.draw(5));
        return ` ${op} ${atom()}`;
      });
    }
    if (k === 7n) {
      const op = dotOp();
      const x = atom();
      return `.${op}(${x}, ${atom()})`;
    }
    if (k === 8n) {
      const op = dotOp();
      const x = atom();
      return `(.${op})(${x}, ${atom()})`;
    }
    if (k === 9n) return ix(["f(.+)", "T{.+}", "(.+)", ".*", "x = .-", "f.(.+)", "T{(.+)}"], c.draw(6));
    if (k === 10n) {
      const a1 = args();
      return `f(${a1})${doBlock()}`;
    }
    if (k === 11n) {
      const a1 = args();
      return `h(f(${a1})${doBlock()})`;
    }
    // A call of no arguments but its `do` block. (`f(x, y -> y)`, whose `->` is no `do` block, waits on
    // layer 4's `->`: ast's test has it.)
    return `f()${doBlock()}`;
  };

  const sep = ix(["; ", "\n"], c.draw(1));
  return textInt(joined(1n + c.draw(2), sep, expr));
}

/** An atom of ast's programs: a name, `1`, a call or a sum. Python builds the list (three names) before it draws. */
function astAtom(c: Choices): string {
  const n1 = astName(c);
  const n2 = astName(c);
  const n3 = astName(c);
  return ix([n1, "1", `g(${n2})`, `(${n3} + 1)`], c.draw(3));
}

/**
 * Names and definitions (#296 layer 4), for ast's conversion: macro calls (`@m`, `@.`, with and without
 * parentheses, with a `do` block), `var"…"`, `module` and `baremodule`, `local` and `global` with `const`
 * or a tuple, `import` and `using` paths, `where` with braces, `->` with each shape of arguments, the
 * anonymous `function (xs...)`, and `try` with each set of clauses.
 */
export function genNameProgram(c: Choices): bigint {
  const name = () => astName(c);
  const atom = () => astAtom(c);
  // `n` names, drawn in order (Python's list of `name()` calls, built before its index is drawn).
  const names = (n: number) => Array.from({ length: n }, name);

  const macro = (): string => {
    // Through a dotted name, Julia quotes the macro's name: `(. A (QuoteNode @m))` (layer 6).
    const m = ix(["@m", "@.", "@show", "@A.m", "A.@m", "@A.B.m", "A.@.", "@A.:m"], c.draw(7));
    const k = c.draw(4);
    if (k === 4n) {
      // String and command macros, through a dotted name too (``A.c`a` `` keeps Julia's `Core.@cmd` call,
      // a `GlobalRef`, layer 6), and bare commands.
      const quote = ix(['"', "`", '"""', "```"], c.draw(3));
      let prefix: string;
      if (quote === "`" || quote === "```") {
        const [n1, n2] = names(2) as [string, string];
        prefix = ix([n1, `A.${n2}`, ""], c.draw(2));
      } else prefix = name();
      return prefix + quote + ix(["a", "x y", "a\\b", "", "ls $x"], c.draw(4)) + quote;
    }
    if (k === 0n) return m;
    if (k === 1n) return `${m} ${joined(1n + c.draw(1), " ", atom)}`;
    let args = joined(c.draw(2), ", ", atom);
    if (c.draw(2) === 0n) {
      const n = name();
      args += `; ${n}=${atom()}`;
    }
    let doPart = "";
    if (k === 3n) {
      const n = name();
      doPart = ` do ${n}\n ${atom()}\nend`;
    }
    return `${m}(${args})${doPart}`;
  };

  const path = (): string => {
    const dots = ix(["", ".", ".."], c.draw(2));
    return dots + joined(1n + c.draw(2), ".", () => name().toUpperCase());
  };

  const arrow = (): string => {
    const n = names(15);
    const p = (i: number) => n[i] as string;
    const left = ix(
      [p(0), `(${p(1)})`, `(${p(2)},)`, `(${p(3)}, ${p(4)})`, `(${p(5)}; ${p(6)}=1)`, `(${p(7)};)`, `(;${p(8)}=1)`, "()", `(${p(9)}...)`,
        `(${p(10)}...; ${p(11)}=1)`, `${p(12)}::Int`, `(${p(13)}; ${p(14)})`],
      c.draw(11),
    );
    const a1 = atom();
    const a2 = atom();
    const body = ix([a1, `begin ${a2} end`], c.draw(1));
    const k = c.draw(2);
    if (k === 0n) return `${left} -> ${body}`;
    if (k === 1n) return `f(${atom()}, ${left} -> ${body})`;
    return `g = ${left} -> ${body}`;
  };

  const tryStmt = (): string => {
    const n1 = name();
    const a1 = atom();
    const a2 = atom();
    let clauses = ix([`\ncatch ${n1}\n ${a1}`, `\ncatch\n ${a2}`, ""], c.draw(2));
    if (clauses && c.draw(1) !== 0n) clauses += `\nelse\n ${atom()}`;
    if (!clauses || c.draw(1) !== 0n) clauses += `\nfinally\n ${atom()}`;
    return `try\n ${atom()}${clauses}\nend`;
  };

  const stmt = (): string => {
    const k = c.draw(10);
    if (k === 8n) return arrow();
    if (k === 9n) return tryStmt();
    if (k === 10n) {
      const [n1, n2, n3, n4, n5, n6] = names(6) as [string, string, string, string, string, string];
      const sig = ix([`(${n1}...)`, `(${n2}...,)`, `(${n3})`, `(${n4}, ${n5})`, `(${n6}::Int...)`], c.draw(4));
      return `function ${sig}\n ${atom()}\nend`;
    }
    if (k === 7n) {
      const n = name();
      return `${n} where ${ix(["T", "{T}", "{T, S}"], c.draw(2))}`;
    }
    if (k === 0n) return macro();
    if (k === 1n) {
      const n = name();
      return ix([`var"${n}"`, 'var"x y" + 1', 'f(var"a")'], c.draw(2));
    }
    if (k === 2n) {
      const body = joined(c.draw(2), "; ", atom);
      return `${ix(["module", "baremodule"], c.draw(1))} M\n${body}\nend`;
    }
    if (k === 3n) {
      const scope = ix(["local", "global"], c.draw(1));
      const j = c.draw(3);
      if (j === 0n) {
        const n = name();
        return `${scope} const ${n} = ${atom()}`;
      }
      if (j === 1n) return `${scope} (${joined(c.draw(2), ", ", name)})`;
      if (j === 2n) return `${scope} ${joined(1n + c.draw(1), ", ", name)}`;
      const n = name();
      return `${scope} ${n} = ${atom()}`;
    }
    if (k === 4n) {
      const j = c.draw(3);
      if (j === 0n) return `import ${path()}`;
      if (j === 1n) {
        const p = path();
        return `using ${p}: ${joined(1n + c.draw(1), ", ", name)}`;
      }
      if (j === 2n) {
        const p = path();
        return `import ${p} as ${name()}`;
      }
      const p = path();
      return `import ${p}, ${path()}`;
    }
    const params = ix(["T", "{T}", "{T, S}", "{T <: Int}", "{T, S; U}", "{}"], c.draw(5));
    if (k === 5n) {
      const n = name();
      return `f(${n}) where ${params} = ${atom()}`;
    }
    if (k === 6n) {
      const n = name();
      return `function f(${n}::T) where ${params}\n ${atom()}\nend`;
    }
    return `${name()} where ${params}`;
  };

  const sep = ix(["; ", "\n"], c.draw(1));
  return textInt(joined(1n + c.draw(2), sep, stmt));
}

/**
 * Generators and n-d arrays (#296 layer 5), for ast's conversion: generators and comprehensions (bare,
 * in brackets, typed, as a call's argument) with one to three `for`s of one or two specs each (`in`, `=`
 * or `∈`, over a name or a tuple), an `if` after a `for`'s specs; and `ncat`, `nrow` and `typed_ncat`,
 * from runs of `;` of each depth between rows, a trailing run, and the empty ones.
 */
export function genGenProgram(c: Choices): bigint {
  const name = () => astName(c);
  const atom = () => astAtom(c);

  const spec = (): string => {
    const n1 = name();
    const n2 = name();
    const n3 = name();
    const lhs = ix([n1, `(${n2}, ${n3})`], c.draw(1));
    const how = ix([" in ", " = ", " \u2208 "], c.draw(2));
    const n4 = name().toUpperCase();
    return lhs + how + ix([n4, "1:3"], c.draw(1));
  };

  const forPart = (): string => {
    let text = ` for ${joined(1n + c.draw(1), ", ", spec)}`;
    if (c.draw(2) === 0n) text += ` if ${atom()}`;
    return text;
  };

  const generator = (): string => {
    const first = atom();
    const inner = first + joined(1n + c.draw(2), "", forPart);
    return ix([`(${inner})`, `[${inner}]`, `T[${inner}]`, `f(${inner})`, `sum(${inner})`], c.draw(4));
  };

  const array = (): string => {
    const k = c.draw(9);
    if (k === 9n) return ix(["[;;]", "[;;;]", "[1;;]", "T[;;]", "[1 2;;;]", "[;]"], c.draw(5));
    // A row written with spaces is along the second dimension already, so `;;` can't follow it.
    const wide = c.draw(1) === 0n;
    const depths = wide ? [1n, 3n, 4n] : [1n, 2n, 3n, 4n];
    const row = () => joined(1n + (wide ? c.draw(1) : 0n), " ", atom);
    const items = [row()];
    for (let i = 0n, n = 1n + c.draw(3); i < n; i++) {
      items.push(repeated(";", choose(c, depths)));
      items.push(row());
    }
    const sep = ix([" ", ""], c.draw(1));
    let text = items.join(sep);
    if (c.draw(3) === 0n) text += repeated(";", wide ? 3n : 2n + c.draw(1));
    return `${ix(["", "T", "Int"], c.draw(2))}[${text}]`;
  };

  const sep = ix(["; ", "\n"], c.draw(1));
  return textInt(joined(1n + c.draw(2), sep, () => ix([generator, array], c.draw(1))()));
}

// ---- Programs that run, as trees: M5's statements (`genM5RunProgram`) and definitions
// (`genDefRunProgram`), for lowering's runs (#1995). They draw as Python's `gen_m5_run_program` and
// `gen_def_run_program` do, choice for choice, with every pick by `choose` (which raises where Python's
// indexing does) and every list built whole before its index is drawn.

/** Python's `list.pop(i)`: a negative `i` counts from the end, and past either end it raises. */
export function pyPop<T>(list: T[], i: bigint): T {
  const n = BigInt(list.length);
  if (i < -n || i >= n) throw new Error("IndexError: pop index out of range");
  return list.splice(Number(i < 0n ? n + i : i), 1)[0] as T;
}

/** Python's `list.insert(i, x)`: a negative `i` counts from the end, and past either end it is the end. */
export function pyInsert<T>(list: T[], i: bigint, x: T): void {
  const n = BigInt(list.length);
  let at = i < 0n ? i + n : i;
  if (at < 0n) at = 0n;
  if (at > n) at = n;
  list.splice(Number(at), 0, x);
}

/**
 * M5 programs that end, to run (#335): M5's statements over Int64, Bool and `nothing`. `if`/`elseif`/`else`,
 * `?:`, `while`, `let`, `begin`, `local`, `global`, compound assignment, `break` and `continue` (in loops
 * only), `print` and `println`. Each `while` counts on a counter of its own (`k1`, `k2`, `k3` by depth, set
 * to 0 just before it), so that it runs at most three times. Tuples (#378) are held only in `tt`, which no
 * other expression names, with scalar elements, and meet only indexing, `length`, `==`, `===` and printing
 * (nested there): Julia orders tuples with `<`, which M5 doesn't. Destructuring (#378): a pattern of
 * distinct names (nested, or after `local` or `global`) from a tuple literal (fewer elements than names is
 * Julia's syntax error), from `tt`, or from a scalar. `for` (#338) over a short range (of small literals,
 * empty too), a tuple literal, `tt`, or a scalar (a number iterates once, `nothing` not at all), with one
 * or two specs, `break` and `continue`, some `outer`, and some a pattern of names (#390). `print` and
 * `println` take keyword arguments now and then (#379), inline or after a `;`. Implicit multiplication
 * (`2x`, `3(…)`, #395). `^` (#940), but by no negative literal (`2^-1`, which Julia gives a method of its
 * own; not supported yet). Now and then a call of a name or of `tt`, whose value isn't callable (#1801).
 * Not yet: strings, and literals no `Int64` holds.
 */
export function genM5RunProgram(c: Choices): bigint {
  const T = template;
  const names = ["x", "y", "i", "zz"];
  const name = (): Tree => atom(choose(c, names));

  /**
   * What a template's holes ask for, `depth` deep: an expression, a condition, an argument (no bare
   * assignment, which would be a keyword there), a name, or a tuple literal.
   */
  const make =
    (depth: bigint) =>
    (sort: string): Filler => {
      const rules: Record<string, (depth: bigint) => Tree> = { expr, test, arg: argument, tuple: tupleLit, name: () => name() };
      const rule = rules[sort];
      if (rule === undefined) throw new Error(`KeyError: '${sort}'`);
      return rule(depth);
    };

  function expr(depth: bigint): Tree {
    const k = depth > 0n ? c.draw(7) : c.draw(2);
    const below = make(depth - 1n);
    if (k === 0n) return atom(choose(c, [String(c.draw(20)), "true", "false", "nothing", "-3"]));
    if (k === 1n || k === 2n) return name();
    if (k === 3n) return infix(c, choose(c, OPERATORS.m5run as string[]), () => expr(depth - 1n), name);
    if (k === 4n) {
      // Implicit multiplication (#395): a number before a name or a bracketed expression.
      if (c.draw(3) === 0n) return T(choose(c, ["(juxtapose ?n ?a:name)", "(juxtapose ?n ?a:expr)"])).fill(below, { n: String(c.draw(9)) });
      return T(choose(c, ["(call-pre - ?a:expr)", "(call-pre ! ?a:expr)"])).fill(below);
    }
    if (k === 5n) return comparison(c, [expr(depth - 1n), "<", expr(depth - 1n), "<=", expr(depth - 1n)]);
    if (k === 6n) return T("(? ?c:test ?a:expr ?b:expr)").fill(below);
    if (k === 7n && c.draw(3) === 0n) return tupleExpr(depth - 1n);
    return T("(= ?x:name ?a:expr)").fill(below);
  }

  // A condition: a comparison most often, so that more programs take their branches than stop at a
  // TypeError. Now and then two of them, under an `&&` or an `||`.
  function test(depth: bigint): Tree {
    if (c.draw(3) === 0n) return expr(depth);
    if (c.draw(23) === 23n) return infix(c, choose(c, LOGIC), () => test(depth - 1n > 0n ? depth - 1n : 0n));
    return infix(c, choose(c, COMPARE), () => expr(depth));
  }

  // An assignment in a call or a tuple is a keyword argument or a named tuple's field: in a block, it is
  // an assignment.
  function argument(depth: bigint): Tree {
    const a = expr(depth);
    return assigns(a) ? T(choose(c, ["(block ?a)", "(block-p ?a)"])).fill(null, { a }) : a;
  }

  // Positional arguments; now and then keyword ones too (#379), inline or after a `;` (a bare name there
  // is `name = name`), their names distinct but now and then (Julia's syntax error, #397).
  function callArgs(): Tree[] {
    const args: Tree[] = [];
    for (let i = c.draw(2); i > 0n; i--) args.push(argument(c.draw(2)));
    if (c.draw(3) !== 0n) return args;
    const left = [...names];
    const repeat = c.draw(7) === 0n;
    const take = (): string => (repeat ? choose(c, left) : pyPop(left, c.draw(left.length - 1)));
    const keyword = (): Tree => {
      const x = take();
      return T("(= ?x ?a)").fill(null, { x, a: expr(c.draw(2)) });
    };
    for (let i = c.draw(2); i > 0n; i--) {
      const at = c.draw(args.length);
      pyInsert(args, at, keyword());
    }
    const params: (Tree | string)[] = [];
    for (let i = c.draw(2); i > 0n; i--) params.push(c.draw(2) === 0n ? take() : keyword());
    return params.length || c.draw(3) === 0n ? [...args, T("(parameters ?kw...)").fill(null, { kw: params })] : args;
  }

  const tupleOf = (items: (Tree | string)[]): Tree => T(items.length === 1 ? "(tuple-p-, ?x...)" : "(tuple-p ?x...)").fill(null, { x: items });

  function tupleLit(depth: bigint): Tree {
    const items: Tree[] = [];
    for (let i = c.draw(3); i > 0n; i--) items.push(argument(c.draw(depth > 0n ? depth : 0n)));
    return tupleOf(items);
  }

  // Distinct names; a tuple literal on the right has at least as many elements as the pattern.
  function destructure(depth: bigint): Tree {
    const left = [...names];
    const taken: string[] = [];
    for (let i = 2n + c.draw(1); i > 0n; i--) taken.push(pyPop(left, c.draw(left.length - 1)));
    const args = (n: bigint, dd: bigint): Tree[] => {
      const out: Tree[] = [];
      for (let i = n; i > 0n; i--) out.push(argument(dd));
      return out;
    };
    let pattern: Tree;
    let k: bigint;
    let rhs: Tree | null;
    if (c.draw(2) === 0n) {
      pattern = T("(tuple ?a ?rest)").fill(null, { a: ix(taken, 0n), rest: tupleOf(taken.slice(1)) });
      k = c.draw(2);
      rhs = k === 0n ? tupleOf([argument(depth), tupleOf(args(BigInt(taken.length) - 1n, 0n))]) : null;
    } else {
      pattern = T("(tuple ?x...)").fill(null, { x: taken });
      k = c.draw(4);
      if (k === 0n) rhs = tupleOf(args(BigInt(taken.length) + c.draw(1), depth));
      else if (k === 3n) rhs = tupleOf([...taken].reverse());
      else if (k === 4n) rhs = tupleOf(args(1n, depth));
      else rhs = null;
    }
    if (rhs === null) rhs = k === 1n ? atom("tt") : expr(depth);
    return T(choose(c, ["(= ?p ?v)", "(= ?p ?v)", "(local (= ?p ?v))", "(global (= ?p ?v))"])).fill(null, { p: pattern, v: rhs });
  }

  function tupleExpr(depth: bigint): Tree {
    const mk = (sort: string): Filler => {
      const rules: Record<string, () => Filler> = {
        small: () => atom(choose(c, ["0", "1", "2", "3", "-1"])),
        count: () => atom(choose(c, ["0", "2", "9", "-1", "true", "i"])),
        index: () => atom(choose(c, ["1", "2", "0", "true", "i"])),
        any: () => atom(choose(c, ["0", "1", "2", "3", "-1", "true", "false", "i"])),
        name,
        tuple: () => tupleLit(depth),
        arg: () => argument(depth),
      };
      const rule = rules[sort];
      if (rule === undefined) throw new Error(`KeyError: '${sort}'`);
      return rule();
    };
    let forms: string[][];
    if (c.draw(3) === 0n) {
      // #405: `first`/`last` of a range and a count, and several indices (trailing `1`s).
      forms = [
        ["(call length (call first (call-i ?a:small : ?b:small) ?n:count))", "(call length (call last (call-i ?a:small : ?b:small) ?n:count))"],
        ["(ref (call-i ?a:small : ?b:small) ?i:index ?j:index)"],
        ["(ref ?x:name ?i:index ?j:index)"],
      ];
    } else {
      forms = [
        ["(ref tt ?i:any)"],
        ["(call length tt)", "(call length ?t:tuple)"],
        ["(call-i tt == ?t:tuple)", "(call-i tt != ?t:tuple)", "(call-i tt === ?t:tuple)"],
        ["(ref ?t:tuple ?i:index)"],
        ["(call length ?a:arg)"],
      ];
    }
    return T(choose(c, choose(c, forms))).fill(mk);
  }

  const printed = (args: Tree[]): Tree => call(choose(c, ["print", "println"]), args);

  function block(depth: bigint, loop: boolean): Tree[] {
    const out: Tree[] = [];
    for (let i = c.draw(3); i > 0n; i--) out.push(...stmt(depth, loop));
    return out;
  }

  // Something short.
  function iterand(): Tree {
    const k = c.draw(3);
    if (k === 0n) return T("(call-i ?a : ?b)").fill(null, { a: String(c.draw(3)), b: String(c.draw(3)) });
    return k === 1n ? tupleLit(1n) : k === 2n ? atom("tt") : expr(1n);
  }

  function iterations(): Tree[] {
    let specs: Tree[];
    if (c.draw(3) === 0n) {
      // A pattern of distinct names takes each element apart (#390).
      const [a, b] = choose(c, [
        ["x", "y"],
        ["i", "zz"],
        ["y", "i"],
      ]) as [string, string];
      const over = choose(c, ["(tuple-p (tuple-p ?a:arg ?b:arg) (tuple-p ?c:arg ?d:arg))", "tt", "(tuple-p-, (tuple-p ?a:arg ?b:arg))"]);
      specs = [T("(in (tuple-p ?x ?y) ?over)").fill(null, { x: a, y: b, over: T(over).fill(make(1n)) })];
    } else {
      const outer = c.draw(3) === 0n && c.draw(1) === 1n;
      specs = [T(outer ? "(in (outer ?x) ?over)" : "(in ?x ?over)").fill(null, { x: name(), over: iterand() })];
    }
    if (c.draw(3) === 0n) specs.push(T("(in ?x ?over)").fill(null, { x: name(), over: iterand() }));
    return specs;
  }

  /** What follows an `if`'s condition: its block, and now and then `elseif`s and an `else`. */
  function branches(depth: bigint, loop: boolean): Tree[] {
    const out = [T("(block ?body...)").fill(null, { body: block(depth, loop) })];
    const k = c.draw(3);
    if (k === 1n) out.push(T("(block ?body...)").fill(null, { body: block(depth, loop) }));
    else if (k > 1n) out.push(T("(elseif ?c ?rest...)").fill(null, { c: test(c.draw(2)), rest: branches(depth, loop) }));
    return out;
  }

  const LOCALS = ["local", "global"].flatMap((word) => ["?x:name", "(= ?x:name ?a:expr)", "?x:name ?y:name"].map((what) => `(${word} ${what})`));

  /** One statement, as a list: a `while` comes with the statement that sets its counter. */
  function stmt(depth: bigint, loop: boolean): Tree[] {
    // Python's `{...}[sort](c.draw(2))`: the draw is made for a name too.
    const value = (sort: string): Filler => {
      const rules: Record<string, (depth: bigint) => Tree> = { name: () => name(), expr, test };
      const rule = rules[sort];
      if (rule === undefined) throw new Error(`KeyError: '${sort}'`);
      return rule(c.draw(2));
    };
    if (c.draw(5) === 0n) {
      // Tuples: `tt` set, printed (nested too), or read; or a destructuring.
      if (c.draw(2) === 0n) return [destructure(1n)];
      const k = c.draw(2);
      if (k === 0n) return [T("(= tt ?a:tuple)").fill(make(1n))];
      if (k === 1n) return [printed([T(choose(c, ["tt", "?a:tuple", "(tuple-p ?a:tuple tt)"])).fill(make(1n))])];
      return [tupleExpr(1n)];
    }
    const k = depth > 0n ? c.draw(11) : c.draw(3);
    if (k === 0n) return [T("(= ?x:name ?a:expr)").fill(value)];
    if (k === 1n) {
      const op = choose(c, ASSIGN_OPS.m5run as string[]);
      const right = op === "^" ? exponent(c, name, () => expr(0n)) : expr(c.draw(1));
      return [T("(op= ?x:name ?op ?a)").fill(value, { op, a: right })];
    }
    if (k === 2n) return [printed(callArgs())];
    // Now and then an `&` (#405): Julia's invalid syntax, ahead of the statement's other errors.
    if (k === 3n) return [c.draw(31) !== 0n ? expr(c.draw(3)) : T("(call print (& ?x:name))").fill(value)];
    if (k === 4n) return [T("(if ?c:test ?rest...)").fill(value, { rest: branches(depth - 1n, loop) })];
    if (k === 5n && c.draw(1) === 0n) return [T("(for (iteration ?specs...) (block ?body...))").fill(null, { specs: iterations(), body: block(depth - 1n, true) })];
    if (k === 5n || k === 6n) {
      // The counter bounds the loop whatever the rest of the condition is: `&&` is the root, and the
      // printer brackets an `||` under it.
      const count = "(call-i (= ?k (call-i ?k + 1)) <= 3)";
      const t = T(choose(c, [`(while ${count} (block ?body...))`, `(while (&& ${count} ?c:test) (block ?body...))`]));
      const counter = `k${4n - depth}`;
      return [T("(= ?k 0)").fill(null, { k: counter }), t.fill(make(c.draw(1)), { k: counter, body: block(depth - 1n, true) })];
    }
    if (k === 7n) {
      const binds: Tree[] = [];
      for (let i = c.draw(2); i > 0n; i--) binds.push(T(choose(c, ["?x:name", "(= ?x:name ?a:expr)"])).fill(make(c.draw(1))));
      return [T("(let (block ?binds...) (block ?body...))").fill(null, { binds, body: block(depth - 1n, loop) })];
    }
    if (k === 8n) return [T("(block ?body...)").fill(null, { body: block(depth - 1n, loop) })];
    if (k === 9n) return [T(choose(c, LOCALS)).fill(make(c.draw(1)))];
    if (loop) return [T(choose(c, ["(break)", "(continue)"])).fill()];
    return [T("(= ?x:name ?a:expr)").fill(value)];
  }

  // Most programs set the names first, so that fewer stop at an UndefVarError.
  const stmts: Tree[] = c.draw(3) === 0n ? [] : ["(= x 1)", "(= y 2)", "(= i 0)", "(= zz true)", "(= tt (tuple-p 1 2.5 nothing))"].map((t) => T(t).fill());
  for (let i = 1n + c.draw(3); i > 0n; i--) stmts.push(...stmt(3n, false));
  if (c.draw(7) === 0n) {
    // A value called (#1801): a number, a `Bool`, `nothing` or a tuple isn't callable; now and then with a
    // keyword argument, through `Core.kwcall` (#1847).
    const forms = ["(call ?f:name ?a:arg)", "(call tt ?a:arg)", "(call ?f:name)", "(call ?f:name (= k ?a:arg))", "(call tt ?a:arg (parameters (= k ?b:arg)))"];
    stmts.push(T(choose(c, forms)).fill(make(1n)));
  }
  return program(c, stmts);
}

/**
 * The sorts of `genDefRunProgram`'s expressions, each with its simplest values: `Type` is a type as a
 * value, `IntType` only `Int` (what `::Type{Int}` takes), `Pair` a `Tuple{Int, Bool}`, and `TypeInt` a
 * type and an `Int` in a tuple, a `Tuple{DataType, Int64}`: a type inside a tuple has its kind (#1004).
 * `Println` and `Isa` are those functions, which `::typeof(println)` tells apart (#2088).
 */
export const DEF_VALUES: Record<string, string[]> = {
  Int: ["0", "1", "2", "3", "7", "9", "-2"],
  Bool: ["true", "false"],
  Type: ["Int", "Bool"],
  IntType: ["Int"],
  Pair: ["(tuple-p 1 true)"],
  Tuple: ["(tuple-p)", "(tuple-p 1 true)"],
  TypeInt: ["(tuple-p Int 1)", "(tuple-p Bool 1)"],
  // Functions as values, each a sort of its own, for `::typeof(f)` (#2088).
  Println: ["println"],
  Isa: ["isa"],
};
const DEF_SORTS = Object.keys(DEF_VALUES);
/** A value of the first sort is one of the second. */
export const DEF_WIDER: [string, string][] = [
  ["IntType", "Type"],
  ["Pair", "Tuple"],
];
/** A parameter's annotations, and the sorts of argument each takes. */
export const DEF_ANNOTATIONS: [string, string[]][] = [
  ["?p", DEF_SORTS],
  ["(::-i ?p Int)", ["Int"]],
  ["(::-i ?p Bool)", ["Bool"]],
  ["(::-i ?p Any)", DEF_SORTS],
  ["(::-i ?p DataType)", ["Type"]],
  ["(::-i ?p (curly Type Int))", ["IntType"]],
  ["(::-i ?p Type)", ["Type"]],
  ["(::-i ?p (curly Union Int Bool))", ["Int", "Bool"]],
  ["(::-i ?p (curly Tuple Int Bool))", ["Pair"]],
  ["(::-i ?p (curly Union Bool DataType))", ["Bool", "Type"]],
  ["(::-i ?p (curly Union Bool (curly Tuple Int Bool) (curly Tuple)))", ["Bool", "Pair", "Tuple"]],
  ["(::-i ?p (curly Tuple (curly Union Bool Int) (curly Union Bool (curly Tuple Int))))", ["Pair"]],
  // A type inside a tuple (#1004, #1422): `(Int, 1)` is a `Tuple{DataType, Int}`, so the first takes it and
  // the third does; `Tuple{Type{Int}, Int}` takes no value at all, and its calls are Julia's `MethodError`.
  ["(::-i ?p (curly Tuple DataType Int))", ["TypeInt"]],
  ["(::-i ?p (curly Tuple (curly Type Int) Int))", ["TypeInt"]],
  ["(::-i ?p (curly Tuple (curly Union Int Type) Int))", ["TypeInt"]],
  // A curly whose head is a global holding a type (#2088, #1855): `TT = Tuple` and `UU = Union`, which the
  // program defines first when an annotation names them (`DEF_ALIASES`).
  ["(::-i ?p (curly TT Int Bool))", ["Pair"]],
  ["(::-i ?p (curly UU Bool (curly TT Int Bool)))", ["Bool", "Pair"]],
  ["(::-i ?p (curly Tuple (curly UU Bool Int) Bool))", ["Pair"]],
  // A call in a type (#2088): a function's own type, alone and in a union.
  ["(::-i ?p (call typeof println))", ["Println"]],
  ["(::-i ?p (curly Union Bool (call typeof isa) (call typeof println)))", ["Bool", "Isa", "Println"]],
];
/** The globals that hold a type, for the annotations above that name them. */
export const DEF_ALIASES: Record<string, string> = { TT: "Tuple", UU: "Union" };
/** A function: its name, the sorts of its arguments, and the sort it gives. */
export type DefSignature = [string, string[], string];
/** The operators that a local may hold (#745), as functions: what each takes and gives. */
export const DEF_HELD: DefSignature[] = [
  ["+", ["Int", "Int"], "Int"],
  ["-", ["Int", "Int"], "Int"],
  ["*", ["Int", "Int"], "Int"],
  ["==", ["Int", "Int"], "Bool"],
  ["<", ["Int", "Int"], "Bool"],
];
/** How an expression of a sort is made from others: each hole's sort is the type its place needs. */
export const DEF_FORMS: Record<string, string[]> = {
  Int: [
    "(call-i ?a:Int + ?b:Int)", "(call-i ?a:Int - ?b:Int)", "(call-i ?a:Int * ?b:Int)", "(call-i ?a:Bool + ?b:Int)",
    "(call-i ?a:Int - ?b:Bool)", "(call-i ?a:Int * ?b:Bool)", "(call-i ?a:Int + ?b:Int ?c:Int)", "(call-i ?a:Int * ?b:Int ?c:Int)",
    "(call-i ?a:Int & ?b:Int)", "(call-i ?a:Int | ?b:Int)",
  ],
  Bool: [
    "(call-i ?a:Int < ?b:Int)", "(call-i ?a:Int < ?b:Int)", "(call-i ?a:Bool < ?b:Int)", "(call-i ?a:Int == ?b:Int)",
    "(comparison ?a:Int < ?b:Int < ?c:Int)", "(comparison ?a:Int == ?b:Int < ?c:Int)",
    "(comparison ?a:Int < ?b:Int == ?c:Int < ?d:Int)",
    "(call-i ?a:Bool == ?b:Bool)", "(call-i ?a:Bool & ?b:Bool)", "(call-i ?a:Bool | ?b:Bool)",
    "(call-i ?a:Type == ?b:Type)", "(call-i ?a:Tuple == ?b:Tuple)",
  ],
};

/** How many times `name` is written in `tree`. */
export const mentions = (tree: Tree, name: string): number =>
  tree instanceof Node ? tree.children.reduce((n, x) => n + mentions(x, name), 0) : tree.text === name ? 1 : 0;

/** `tree` with the subtree `old` (that very one) replaced by `neu`. Every other node is built anew, as Python's `swap` builds it. */
export const swap = (tree: Tree, old: Tree, neu: Tree): Tree =>
  tree === old ? neu : tree instanceof Node ? new Node(tree.head, tree.children.map((x) => swap(x, old, neu))) : tree;

/** Annotation macros on a definition, and hints alone in a body (#2077): lowering drops them. */
export const DEF_ANNOTATION_MACROS = [
  "(macrocall (macro_name inline) ?d)",
  "(macrocall (macro_name noinline) ?d)",
  "(macrocall (. Base (macro_name propagate_inbounds)) ?d)",
  // `@boundscheck blk`, whose block always runs (#2077, the maintainer's answer B).
  "(macrocall (macro_name boundscheck) ?d)",
];
export const BODY_HINTS = ["(macrocall (macro_name inline))", "(macrocall (macro_name noinline))", "(macrocall (. Base (macro_name _propagate_inbounds_meta)))"];

/** Docstrings' texts (#2076): any, since lowering drops them. */
// Declared return types (#2085), by the sort a body gives: the type, and the sort of what the call then
// gives. Its own type, a wider one, or one it converts to: `Int` from a `Bool`, and `Bool` from an `Int`,
// which throws an `InexactError` but for 0 and 1.
export const DEF_RETURN_TYPES: Record<string, [string, string][]> = {
  Int: [["Int", "Int"], ["Integer", "Int"], ["Any", "Int"], ["Bool", "Bool"]],
  Bool: [["Bool", "Bool"], ["Int", "Int"], ["Any", "Bool"]],
  Type: [["DataType", "Type"], ["Type", "Type"], ["Any", "Type"]],
  Tuple: [["Tuple", "Tuple"], ["Any", "Tuple"]],
};

// A docstring's texts (#2076). The last interpolates a call that prints (#2133): Julia runs it after the
// definition it documents, or alone before a name or a signature.
export const DOC_TEXTS = ['"Doc."', '"Adds `x`."', '"f(x)\\n\\nTwice."', '"Doc $(print(0))."'];

/** A docstring's text from `DOC_TEXTS`, as a `string` node's children: its text, or the parts around `print(0)`. */
export function docParts(text: string): Tree[] {
  if (!text.includes("$")) return [atom(text)];
  return [atom('"Doc "'), template("(call print 0)").fill(null, {}), atom('"."')];
}

/** Python's `list(zip(a, b))`. */
const zip = <A, B>(a: readonly A[], b: readonly B[]): [A, B][] => a.slice(0, Math.min(a.length, b.length)).map((x, i) => [x, b[i] as B]);

/**
 * Programs with function definitions to run (#656): one to three definitions, long and short forms, with
 * no parameters to two, plain or typed (`Int`, `Bool`, `Any`), a name now and then defined again (a
 * redefinition, or a second method), `return` from an `if`, and a body's own local; then calls of them,
 * printed. A body calls only functions defined before it, by other names, and none whose bodies can call
 * back to it, so no call recurses, even through a redefinition, and every program ends. Type values
 * (`Int`, `Bool`) are arguments too, and `::DataType`, `::Type{Int}` and `::Type` annotations, so that
 * calls dispatch on `Core.TypeEgal{T}` (#655). `Union{…}` and `Tuple{…}` annotations, with the tuples
 * `(1, true)` and `()` (#739), and curlies inside them (#764), `Type{Int}` among them, with `(Int, 1)` and
 * `(Bool, 1)`: a type inside a tuple has its kind, so `Tuple{Type{Int}, Int}` takes neither (#1004).
 * Curlies whose head is a global holding `Tuple` or `Union` (`TT{Int, Bool}`, #2088), which the program
 * defines first, and `typeof(println)` (#2088), alone and in a union, with the functions `println` and
 * `isa` as values. Now and then a default for the last parameter, or both, and calls that leave them out
 * (#739): a parameter then sometimes has the function's own name, or the name of a function or a global
 * that its default reads, and a default may assign an earlier parameter (#745). Or a Vararg last parameter
 * (`b...`, `b::Int...`), called with one argument fewer or more (#739). A body or a `let` may call through
 * a local that holds a function (#745), now and then one that an argument assigns, or that is undefined.
 * Annotation macros and docstrings now and then (#2076, #2077), and an unnamed typed parameter (#2078).
 * Now and then a declared return type (`f(a)::Integer = …`, #2085), the body's sort's own type, a wider
 * one, or one it converts to. Ends with `nothing`, so that no function is the outcome.
 *
 * Expressions are typed (#752): each is made for a sort, from forms whose holes have the sorts their
 * places need, and a call passes what the callee's signature takes. Now and then one is of any sort
 * instead, so some calls still have no method, or two that are ambiguous (both `MethodError`).
 */
export function genDefRunProgram(c: Choices): bigint {
  const T = template;
  const aliases = new Set<string>(); // the globals of DEF_ALIASES that an annotation names
  // (name, its annotations) -> the calls it takes: (name, argument sorts, result's sort). A Map keeps the
  // first place of a key set again, as Python's dict does.
  const signatures = new Map<string, DefSignature[]>();
  const calls = new Map<string, Set<string>>(); // name -> the names its methods' bodies call
  const fits = (have: string, want: string) => have === want || DEF_WIDER.some(([a, b]) => a === have && b === want);
  let globalNames: string[] = [];

  /** Whether calling `n` can reach `target`, through the bodies defined so far. */
  const reaches = (n: string, target: string | null): boolean => {
    const seen = new Set<string>();
    const todo = [n];
    while (todo.length) {
      const x = todo.pop() as string;
      if (x === target) return true;
      if (!seen.has(x)) {
        seen.add(x);
        todo.push(...(calls.get(x) ?? []));
      }
    }
    return false;
  };

  const valuesOf = (sort: string): string[] => {
    const v = DEF_VALUES[sort];
    if (v === undefined) throw new Error(`KeyError: '${sort}'`);
    return v;
  };
  const value = (sort: string): Tree => T(choose(c, valuesOf(sort))).fill();

  /** The sort asked for, or now and then any. */
  const astray = (sort: string): string => (c.draw(15) === 15n ? choose(c, DEF_SORTS) : sort);

  /**
   * The calls that a body of `me` may make: a redefinition must not close a cycle, so to no function whose
   * bodies can call back to `me`; nor to one that a parameter's name in `scope` hides. Outside a
   * definition `me` is null.
   */
  const able = (me: string | null, scope: [string, string][] = []): DefSignature[] => {
    const hidden = new Set<string | null>([me, ...scope.map(([p]) => p)]);
    return [...signatures.values()].flat().filter((x) => !hidden.has(x[0]) && !reaches(x[0], me));
  };

  /**
   * The two statements of a call through a local `t` (#745), and the sort it gives. The call is of the
   * function's arity, or one more. Now and then its first argument assigns `t`, which doesn't change what
   * is called, or `t` is undefined. `val(sort)` makes an argument.
   */
  const throughLocal = (me: string | null, called: Set<string>, val: (sort: string) => Tree, scope: [string, string][] = []): [Tree[], string] => {
    const held = (): DefSignature => {
      const some = able(me, scope);
      const x = choose(c, some.length && c.draw(3) !== 0n ? some : DEF_HELD);
      called.add(x[0]);
      return x;
    };
    const [f, takes, gives] = held();
    const args = takes.map((s) => val(s));
    if (c.draw(7) === 0n) args.push(val("Int"));
    if (args.length && c.draw(3) === 0n) args[0] = T("(block-p (= t ?f) ?a)").fill(null, { f: held()[0], a: args[0] as Tree });
    const local = c.draw(7) === 0n ? T("(local t)").fill() : T("(local (= t ?f))").fill(null, { f });
    return [[local, call("t", args)], gives];
  };

  const definition = (): Tree => {
    const me = choose(c, ["f", "g", "h"]);
    const called = new Set<string>();

    /**
     * An expression of a sort, over the parameters in `scope` (each a name and its sort). An `exact` one's
     * value is of that sort whenever it has one (#2085): never astray, nor a call or a parameter, whose
     * value may be astray, though an operator's operands may be.
     */
    const expr = (want: string, depth: bigint, scope: [string, string][], exact = false): Tree => {
      const sort = exact ? want : astray(want);
      const make = (s: string): Tree => expr(s, depth - 1n, scope);
      const k = depth > 0n ? c.draw(4) : 0n;
      if (k === 1n || k === 2n) {
        const forms = Object.hasOwn(DEF_FORMS, sort) ? DEF_FORMS[sort] : undefined;
        if (forms?.length) return T(choose(c, forms)).fill(make);
      }
      if (k === 3n && !exact) {
        const some = able(me, scope).filter((x) => fits(x[2], sort));
        if (some.length) {
          const [f, takes] = choose(c, some);
          called.add(f);
          return call(f, takes.map(make));
        }
      }
      if (k === 4n) {
        const a = expr(sort, depth - 1n, scope, exact);
        const b = expr(sort, depth - 1n, scope, exact);
        return T("(? ?c:Bool ?a ?b)").fill(make, { a, b });
      }
      const near = scope.filter(([, s]) => fits(s, sort) && !exact).map(([p]) => p);
      return near.length && c.draw(3) !== 0n ? atom(choose(c, near)) : value(sort);
    };

    /**
     * A parameter's default (#739). It may read the parameters before it; now and then it assigns one, or
     * reads the global of its own parameter's name (#745).
     */
    const fallback = (name: string, sort: string, before: [string, string][]): Tree => {
      const k = c.draw(5);
      if (k === 0n && globalNames.includes(name)) return atom(name);
      const made = expr(sort, 1n, before);
      if (k === 1n && before.length) {
        const [p, s] = choose(c, before);
        return T("(block-p (= ?p ?v) ?a)").fill(null, { p, v: value(s), a: made });
      }
      return made;
    };

    // Its parameters, each with an annotation, and the sort that the body reads it as.
    const names = pySliceTo(["a", "b"], c.draw(2));
    const annotated: string[] = [];
    const takes: string[] = [];
    for (let i = 0; i < names.length; i++) {
      const [text, sorts] = choose(c, DEF_ANNOTATIONS);
      for (const a of Object.keys(DEF_ALIASES)) if (text.includes(` ${a} `)) aliases.add(a);
      annotated.push(text);
      takes.push(choose(c, sorts));
    }
    // Now and then the last has a default, or both have, or it takes the rest of the arguments as a tuple
    // (#739).
    const kLast = names.length ? c.draw(4) : 3n;
    const defaults = kLast === 0n || kLast === 4n;
    // A parameter with the function's own name: the shorter method still calls the function (#745).
    if (defaults && names.length === 2 && c.draw(2) === 0n) names[0] = me;
    const both = defaults && names.length === 2 && c.draw(2) === 0n;
    let named: Tree | null = null;
    if (defaults && c.draw(2) === 0n) {
      // A parameter with the name of a function that its default calls (#745).
      const before = zip(names, takes).slice(0, -1);
      const all = able(me, before);
      const fitting = all.filter((x) => fits(x[2], takes.at(-1) as string));
      const some = fitting.length ? fitting : all;
      if (some.length) {
        const [f, wants] = choose(c, some);
        called.add(f);
        named = call(f, wants.map((s) => expr(s, 0n, before)));
        names[names.length - 1] = f;
      }
    }
    const typed: Tree[] = zip(annotated, names).map(([text, p]) => T(text).fill(null, { p }));
    const scope = zip(names, takes);
    let accepts: string[][] = [takes];
    if (defaults) {
      const last = named ?? fallback(names.at(-1) as string, takes.at(-1) as string, scope.slice(0, -1));
      typed[typed.length - 1] = T("(= ?p ?v)").fill(null, { p: typed.at(-1) as Tree, v: last });
      accepts.push(takes.slice(0, -1));
      if (both) {
        typed[0] = T("(= ?p ?v)").fill(null, { p: typed[0] as Tree, v: fallback(names[0] as string, takes[0] as string, []) });
        accepts.push([]);
      }
    } else if (kLast === 1n) {
      const [text, each] = choose(c, [
        ["?p", "Int"],
        ["(::-i ?p Int)", "Int"],
        ["(::-i ?p Bool)", "Bool"],
      ]) as [string, string];
      annotated[annotated.length - 1] = `(... ${text})`;
      typed[typed.length - 1] = T(annotated.at(-1) as string).fill(null, { p: names.at(-1) as string });
      accepts = [1, 0, 2].map((n) => [...takes.slice(0, -1), ...Array<string>(n).fill(each)]);
      scope[scope.length - 1] = [names.at(-1) as string, "Tuple"];
    }
    // Now and then a parameter under `@nospecialize`, which only hints (#2077).
    const params = typed.map((x) =>
      !(x instanceof Node && (x.head === "=" || x.head === "...")) && c.draw(5) === 5n ? T("(macrocall-p (macro_name nospecialize) ?p)").fill(null, { p: x }) : x,
    );
    const sig = T("(call ?f ?params...)").fill(null, { f: me, params });
    let gives = choose(c, ["Int", "Bool", "Int", "Bool", "Type", "Tuple"]);
    const k = c.draw(3);
    let body: Tree | Tree[];
    // Now and then a declared return type (#2085), which converts each value the method returns: then the
    // values returned are of the sort asked for, never astray, so that none fails to convert, a
    // `MethodError` that eval doesn't write yet (#836).
    const typedReturn = k < 3n && Object.hasOwn(DEF_RETURN_TYPES, gives) && c.draw(5) === 5n;
    if (k < 3n) body = expr(gives, 2n + c.draw(1), scope, typedReturn);
    // Mostly plain values, so that more calls have a method.
    else [body, gives] = throughLocal(me, called, (s) => (c.draw(3) !== 0n ? value(astray(s)) : expr(s, 1n, scope)), scope);
    let tree: Tree;
    if (k === 3n) {
      // A hint alone, first in the body (#2077).
      const lines = c.draw(4) === 4n ? [T(choose(c, BODY_HINTS)).fill(), ...(body as Tree[])] : (body as Tree[]);
      tree = T("(function ?sig (block ?body...))").fill(null, { sig, body: lines });
    } else if (k === 0n) tree = T("(function-= ?sig ?body)").fill(null, { sig, body: body as Tree });
    else if (k === 1n) tree = T("(function ?sig (block (local (= t ?body)) t))").fill(null, { sig, body: body as Tree });
    else {
      const cond = expr("Bool", 1n, scope);
      const early = expr(gives, 1n, scope, typedReturn);
      tree = T("(function ?sig (block (if ?c (block (return ?early))) ?body))").fill(null, { sig, body: body as Tree, c: cond, early });
    }
    if (typedReturn) {
      const [rt, sort] = choose(c, DEF_RETURN_TYPES[gives] as [string, string][]);
      gives = sort;
      tree = swap(tree, sig, T("(::-i ?s ?t)").fill(null, { s: sig, t: atom(rt) }));
    }
    // Now and then a typed parameter that nothing reads is unnamed, `::T` (#2078).
    for (const x of params) {
      const inner = x instanceof Node && x.head === "..." ? (x.children[0] as Tree) : x;
      if (inner instanceof Node && inner.head === "::-i" && mentions(tree, (inner.children[0] as { text: string }).text) === 1 && c.draw(4) === 4n) {
        const unnamed = T("(::-pre ?t)").fill(null, { t: inner.children[1] as Tree });
        tree = swap(tree, inner, unnamed);
      }
    }
    const into = calls.get(me) ?? new Set<string>();
    for (const f of called) into.add(f);
    calls.set(me, into);
    // A definition with the same annotations replaces the one before.
    signatures.set(JSON.stringify([me, annotated]), accepts.map((a): DefSignature => [me, a, gives]));
    return tree;
  };

  /**
   * A definition, now and then under an annotation macro (#2077), and now and then with a docstring
   * (#2076): lowering drops both. One draw decides both, a quarter each, so that the empty stream's
   * program stays short. (Bigint shifts and masks, as Python's on a negative replayed choice.)
   */
  const dressed = (def: Tree): Tree => {
    let tree = def;
    const k = c.draw(15);
    let documentable = true;
    if (k >> 2n === 3n) {
      const macro = choose(c, DEF_ANNOTATION_MACROS);
      tree = T(macro).fill(null, { d: tree });
      // `@boundscheck` expands to an `if` around the definition, which Julia's `Docs` can't document.
      documentable = !macro.includes("boundscheck");
    }
    if ((k & 3n) === 3n && documentable) tree = T("(doc (string ?s...) ?d)").fill(null, { s: docParts(choose(c, DOC_TEXTS)), d: tree });
    return tree;
  };

  // Now and then a global with a parameter's name.
  globalNames = ["a", "b"].filter(() => c.draw(3) === 3n);
  let statements: Tree[] = globalNames.map((x) => T("(= ?x ?v)").fill(null, { x, v: value(choose(c, DEF_SORTS)) }));
  for (let i = 1n + c.draw(2); i > 0n; i--) statements.push(dressed(definition()));
  // The aliases the annotations name, defined before anything else (#2088).
  statements = [...[...aliases].sort().map((x) => T("(= ?x ?v)").fill(null, { x, v: atom(DEF_ALIASES[x] as string) })), ...statements];
  // Now and then a docstring of a function's name or of a signature alone, which defines nothing (#2076).
  if (c.draw(7) === 7n) {
    const [f, takes] = choose(c, able(null));
    const alone = c.draw(1) !== 0n ? atom(f) : T("(call ?f ?x...)").fill(null, { f: atom(f), x: ["a", "b", "c"].slice(0, takes.length).map((n) => atom(n)) });
    statements.push(T("(doc (string ?s...) ?x)").fill(null, { s: docParts(choose(c, DOC_TEXTS)), x: alone }));
  }
  const plain = (sort: string) => value(astray(sort));
  for (let i = 1n + c.draw(2); i > 0n; i--) {
    const [f, takes] = choose(c, able(null));
    const shown = c.draw(1) === 0n ? T("(let (block) (block ?body...))").fill(null, { body: throughLocal(null, new Set(), plain)[0] }) : call(f, takes.map(plain));
    statements.push(T("(call println ?a)").fill(null, { a: shown }));
  }
  return program(c, [...statements, atom("nothing")]);
}

/**
 * Which writes of a run fail (#3844), a bit each, the first the lowest: all from the start or from a later one, as
 * a pipe whose reader has gone; one alone; or some.
 */
export function genPipeMask(c: Choices): bigint {
  const all = (1n << 64n) - 1n;
  const k = c.draw(3);
  const from = c.draw(5);
  if (k === 0n) return 1n << from;
  if (k === 1n) return all;
  if (k === 2n) return (all << from) & all;
  return c.draw(all);
}

/** The common generators, by the names operations use. */
export const GENERATORS: Record<string, Generator> = {
  int: genInt,
  nat: genNat,
  word: genWord,
  shift: genShift,
  exponent: genExponent,
  f64any: genF64Any,
  floatlit: genFloatLiteral,
  source: genSourceText,
  // ast's generators use these too; registered here since syntax.py went (#1983), and pinned with the rest.
  esctext: genEscapeText,
  charlit: genCharLiteral,
  chartext: genCharText,
  // Also eval's (through genF64Print and genIntNear).
  f64bits: genF64Bits,
  intnear: genIntNear,
  f64print: genF64Print,
  // check_coverage.ts and difftest_programs.test.ts use M4's programs too, so they are common's (#1989).
  m4prog: genM4Program,
  // ast's programs (#1990), registered here so that their pins hold them.
  m4expr: genM4Expr,
  m5prog: genM5Program,
  defprog: genDefProgram,
  argsprog: genArgsProgram,
  callprog: genCallProgram,
  nameprog: genNameProgram,
  genprog: genGenProgram,
  // lower's programs (#1995), and difftest_programs.test.ts's.
  m5run: genM5RunProgram,
  defrun: genDefRunProgram,
  base: genBase,
  precision: genPrecision,
  pipemask: genPipeMask,
};

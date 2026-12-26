/**
 * bigfloat's difftest generators and operations (#1980; ported from `tools/python/difftest_gens/bigfloat.py`):
 * what only bigfloat's operations reach, then `GENERATORS` and `CRATE`, one entry a line. What other
 * crates use too is in `common.ts`.
 */
import { at, bytesInt, type Choices, type Generator, genF64, genInt, genPrecision } from "./common.ts";
import type { Crate } from "./index.ts";

/** A sign drawn first (1 is negative), applied to `n`. */
const signed = (negative: boolean, n: bigint) => (negative ? -n : n);

/** One of Julia's five rounding modes for BigFloat. */
export const genBfmode = (c: Choices): bigint => c.draw(4);

/** A decimal exponent within BigFloat's DECIMAL_LIMIT (30000): small, a few hundred, or near it. */
export function genDecexp(c: Choices): bigint {
  const negative = c.draw(1) === 1n;
  const k = c.draw(2);
  const n = k === 0n ? c.draw(30) : k === 1n ? c.draw(400) : 30000n - c.draw(20);
  return signed(negative, n);
}

/**
 * A decimal exponent at any size Ziv's strategy takes (#253): just past DECIMAL_LIMIT, up to a million,
 * near where 10^e leaves MPFR's range (about ±1.388·10^18, overflow above and underflow below), or
 * anywhere up to 2^62; and past 2^62, where every value is an overflow or an underflow (#1572): just
 * past it, or anywhere up to 2^63.
 */
export function genBigdecexp(c: Choices): bigint {
  const negative = c.draw(1) === 1n;
  const k = c.draw(5);
  let n: bigint;
  if (k === 0n) n = 30000n + c.draw(40);
  else if (k === 1n) n = c.draw(1000000);
  else if (k === 2n) n = 1388255822130839000n + c.draw(1000);
  else if (k === 3n) n = c.draw((1n << 62n) - 1n);
  else if (k === 4n) n = (1n << 62n) - 8n + c.draw(16);
  else n = c.draw((1n << 63n) - 1n);
  return signed(negative, n);
}

const utf8 = (s: string) => [...Buffer.from(s, "utf8")];
const ascii = (s: string) => [...s].map((ch) => ch.charCodeAt(0));

const LEADING = [" ", "\t", "\n", "\x0b", "\x0c", "\r"].map(ascii);
const SIGNS = ["", "", "-", "+"].map(ascii);
const WORDS = ["inf", "infinity", "nan", "@inf@", "@nan@", "nan()", "nan(x_1)", "nan(", "infin"].map(ascii);
const RADIXES = [
  ["", "0123456789"],
  ["0x", "0123456789abcdefABCDEF"],
  ["0X", "0123456789aF"],
  ["0b", "01"],
  ["0B", "01"],
].map(([prefix, digits]) => [ascii(prefix as string), ascii(digits as string)] as const);
const EXPONENT_MARKS = ["e", "E", "p", "P", "@"].map(ascii);
const EXPONENT_SIGNS = ["", "-", "+"].map(ascii);
const TRAILING = [" ", "\t", "\u00a0", "\u2000", "\u3000", "\u0085", "\u202f", "\u2028"].map(utf8);

/**
 * Text for parse(BigFloat, ...), as a number whose bytes are the text: spaces, a sign, then a word (inf,
 * infinity, nan with a tail, @inf@, @nan@) in any case or a number (an optional 0x or 0b prefix, digits,
 * a point, and an exponent with e, p or @), then trailing spaces, Unicode ones too. Sometimes a byte is
 * replaced with any byte but a digit, 0 included. Exponents mostly have up to four digits, and
 * sometimes up to 18, past DECIMAL_LIMIT (Ziv's strategy, #253), or 19 to 30, past 2^62, 2^64 and
 * 2^66, where every value is an overflow or an underflow (#1572).
 */
export function genFloatText(c: Choices): bigint {
  const out: number[] = [];
  for (let i = c.draw(2) === 0n ? c.draw(3) : 0n; i > 0n; i--) out.push(...at(LEADING, c.draw(5)));
  out.push(...at(SIGNS, c.draw(3)));
  if (c.draw(4) === 0n) {
    for (const ch of at(WORDS, c.draw(8))) out.push(97 <= ch && ch <= 122 && c.draw(1) !== 0n ? ch ^ 32 : ch);
  } else {
    const [prefix, digits] = at(RADIXES, c.draw(1) !== 0n ? c.draw(4) : 0n);
    out.push(...prefix);
    for (let i = c.draw(6); i > 0n; i--) out.push(at(digits, c.draw(digits.length - 1)));
    if (c.draw(1) !== 0n) {
      out.push(0x2e);
      for (let i = c.draw(5); i > 0n; i--) out.push(at(digits, c.draw(digits.length - 1)));
    }
    if (c.draw(1) !== 0n) {
      out.push(...at(EXPONENT_MARKS, c.draw(4)));
      out.push(...at(EXPONENT_SIGNS, c.draw(2)));
      const count = c.draw(3) !== 0n ? c.draw(4) : c.draw(2) !== 0n ? c.draw(18) : 19n + c.draw(11);
      for (let i = count; i > 0n; i--) out.push(48 + Number(c.draw(9)));
    }
  }
  for (let i = c.draw(2) === 0n ? c.draw(2) : 0n; i > 0n; i--) out.push(...at(TRAILING, c.draw(7)));
  if (out.length > 0 && c.draw(7) === 0n) {
    // Any byte but a digit, which could lengthen an exponent past the limit.
    const b = Number(c.draw(255));
    const i = c.draw(out.length - 1);
    out[Number(i < 0n ? BigInt(out.length) + i : i)] = 48 <= b && b <= 57 ? 58 : b;
  }
  return bytesInt(out);
}

const F64_SPACES = [" ", "\t", "\n", "\x0b", "\x0c", "\r", "\u00a0", "\u2000"].map(utf8);
const F64_WORDS = [
  "inf", "infinity", "nan", "nan()", "nan(123)", "nan(0x1F)", "nan(017)", "nan(08)", "nan(x_1)", "nan(",
  "infin", "nan(18446744073709551616)", "nan(0x)", "nan(1))",
].map(ascii);
const F64_RADIXES = [
  ["", "0123456789"],
  ["", "0000000123456789"],
  ["0x", "0123456789abcdefABCDEF"],
  ["0X", "0f"],
].map(([prefix, digits]) => [ascii(prefix as string), ascii(digits as string)] as const);

/**
 * The exact decimal of a binary64 midpoint (or float) near a random pattern, as `digits` `e` `exponent`:
 * sometimes cut to fewer significant digits, and nudged by -1, 0 or 1 in its last digit. Rounding is
 * hardest there: up to 767 significant digits decide it.
 */
function nearMidpoint(c: Choices): number[] {
  const k = c.draw(3);
  const field = k === 0n ? c.draw(2046) : k === 1n ? c.draw(3) : k === 2n ? 2044n + c.draw(2) : 1023n + c.draw(60) - 30n;
  const frac = c.draw((1n << 52n) - 1n);
  const m = field === 0n ? frac : frac | (1n << 52n);
  const e = (field === 0n ? 1n : field) - 1075n;
  const twice = 2n * m + (c.draw(3) !== 0n ? 1n : 0n);
  let digits = e - 1n >= 0n ? twice << (e - 1n) : twice * 5n ** (1n - e);
  let exp = e - 1n >= 0n ? 0n : e - 1n;
  const text = digits.toString();
  if (c.draw(1) === 0n && text.length > 1) {
    const keep = 1 + Number(c.draw(BigInt(Math.min(text.length - 1, 40))));
    digits = BigInt(text.slice(0, keep));
    exp += BigInt(text.length - keep);
  }
  digits += c.draw(2) - 1n;
  if (digits < 0n) digits = 0n;
  return ascii(`${digits}e${exp}`);
}

/**
 * Text for parse(Float64, ...) (#2002), as a number whose bytes are the text: ASCII spaces (a
 * non-ASCII one sometimes, which rc1 refuses), a sign, then a word (inf, infinity, nan with a payload)
 * in any case, a decimal near a midpoint between two floats, or digits in decimal or after 0x with a
 * point and an exponent (e or p, small, near the range's ends, or far past them); then spaces.
 * Sometimes a byte is replaced with any byte but a digit.
 */
export function genF64Text(c: Choices): bigint {
  const out: number[] = [];
  for (let i = c.draw(2) === 0n ? c.draw(2) : 0n; i > 0n; i--) out.push(...at(F64_SPACES, c.draw(7)));
  out.push(...at(SIGNS, c.draw(3)));
  const kind = c.draw(5);
  if (kind === 0n) {
    for (const ch of at(F64_WORDS, c.draw(13))) out.push(97 <= ch && ch <= 122 && c.draw(1) !== 0n ? ch ^ 32 : ch);
  } else if (kind === 1n) {
    out.push(...nearMidpoint(c));
  } else {
    const [prefix, digits] = at(F64_RADIXES, c.draw(1) !== 0n ? c.draw(3) : 0n);
    const hex = prefix.length > 0;
    out.push(...prefix);
    const many = c.draw(7) === 0n ? 20n + c.draw(30) : c.draw(19);
    for (let i = many; i > 0n; i--) out.push(at(digits, c.draw(digits.length - 1)));
    if (c.draw(1) !== 0n) {
      out.push(0x2e);
      for (let i = c.draw(7) === 0n ? 20n + c.draw(30) : c.draw(8); i > 0n; i--) out.push(at(digits, c.draw(digits.length - 1)));
    }
    if (c.draw(1) !== 0n) {
      out.push(at(hex ? ascii("pP") : ascii("eE"), c.draw(1)));
      out.push(...at(EXPONENT_SIGNS, c.draw(2)));
      const r = c.draw(3);
      const n = r === 0n ? c.draw(30) : r === 1n ? (hex ? 1000n : 280n) + c.draw(hex ? 120n : 60n) : r === 2n ? c.draw(400) : c.draw(10n ** 12n);
      out.push(...ascii(n.toString()));
    }
  }
  for (let i = c.draw(2) === 0n ? c.draw(2) : 0n; i > 0n; i--) out.push(...at(F64_SPACES, c.draw(7)));
  if (out.length > 0 && c.draw(15) === 0n) {
    const b = Number(c.draw(255));
    const i = c.draw(out.length - 1);
    out[Number(i)] = 48 <= b && b <= 57 ? 58 : b;
  }
  return bytesInt(out);
}

/** A word that only fills a line to the four words the driver replies to (`f64parse`); no choice drawn. */
export const genZero = (_c: Choices): bigint => 0n;

const INT_SPACES = [" ", "\t", "\n", "\u00a0", "\u0085", "\u1680", "\u2000", "\u2028", "\u3000", "\u202f"].map(utf8);
const INT_SIGNS = ["", "", "-", "+"].map(ascii);
const INT_PREFIXES = ["", "", "", "0x", "0o", "0b", "0X", "0B", "0"].map(ascii);
const INT_BASES = [10n, 10n, 16n, 2n, 8n, 36n, 62n];
const INT_WIDTHS = [7n, 8n, 15n, 16n, 31n, 32n, 63n, 64n, 127n, 128n];
const BOOL_WORDS = ["true", "false", "tru", "TRUE", "truee", "0", "1", "01", "0x1", "2"].map(ascii);

/** `n` in `base` with Julia's digits (`0`-`9`, then `a`-`z` up to base 36, `A`-`Z` and `a`-`z` past it), letters in either case up to 36 when `upper`. */
function intDigits(n: bigint, base: bigint, upper: boolean): number[] {
  const out: number[] = [];
  do {
    const d = Number(n % base);
    out.push(d < 10 ? 48 + d : base <= 36n ? (upper ? 55 : 87) + d : d < 36 ? 55 + d : 61 + d);
    n /= base;
  } while (n > 0n);
  return out.reverse();
}

/**
 * Text for `parse(T, text; base)` of an integer or `Bool` (#2002): spaces (Unicode ones too), a sign,
 * spaces, a prefix (`0x`, `0o`, `0b`, upper case too), then the digits of a number in a base, small,
 * near a width's limit or of any size up to 130 bits, then spaces; or one of `Bool`'s words. Sometimes
 * a byte is replaced with any byte.
 */
export function genIntText(c: Choices): bigint {
  const out: number[] = [];
  for (let i = c.draw(2) === 0n ? c.draw(2) : 0n; i > 0n; i--) out.push(...at(INT_SPACES, c.draw(INT_SPACES.length - 1)));
  if (c.draw(6) === 0n) out.push(...at(BOOL_WORDS, c.draw(BOOL_WORDS.length - 1)));
  else {
    out.push(...at(INT_SIGNS, c.draw(3)));
    if (c.draw(5) === 0n) out.push(...at(INT_SPACES, c.draw(INT_SPACES.length - 1)));
    out.push(...at(INT_PREFIXES, c.draw(INT_PREFIXES.length - 1)));
    const k = c.draw(2);
    let n: bigint;
    if (k === 0n) n = c.draw(300);
    else if (k === 1n) n = (1n << at(INT_WIDTHS, c.draw(INT_WIDTHS.length - 1))) - 2n + c.draw(3);
    else n = c.draw((1n << c.draw(130)) - 1n);
    const base = c.draw(3) === 0n ? 2n + c.draw(60) : at(INT_BASES, c.draw(INT_BASES.length - 1));
    if (c.draw(8) !== 0n) out.push(...intDigits(n, base, c.draw(1) === 1n));
  }
  for (let i = c.draw(2) === 0n ? c.draw(2) : 0n; i > 0n; i--) out.push(...at(INT_SPACES, c.draw(INT_SPACES.length - 1)));
  if (out.length > 0 && c.draw(7) === 0n) {
    const i = c.draw(out.length - 1);
    out[Number(i < 0n ? BigInt(out.length) + i : i)] = Number(c.draw(255));
  }
  return bytesInt(out);
}

/** Whether the type is signed: 0 or 1. */
export const genIntSigned = (c: Choices): bigint => c.draw(1);

/** A width of Julia's integer types, or 1 for `Bool`. */
export const genIntBits = (c: Choices): bigint => at([1n, 8n, 16n, 32n, 64n, 128n], c.draw(5));

/** A base for `parse`: none (0) half the time, else 2 to 62, or rarely 1 or 63, which Julia refuses. */
export function genIntBase(c: Choices): bigint {
  const k = c.draw(15);
  if (k < 8n) return 0n;
  if (k === 8n) return 1n + 62n * c.draw(1);
  if (k === 9n) return 2n + c.draw(60);
  return at([2n, 8n, 10n, 16n, 36n, 62n], k - 10n);
}

/**
 * `inttext`'s integer (#2002): small, near a width's limit either side of 0, of any size up to 127
 * bits, or rarely a `UInt128` past `Int128` (which a base of 0 or below meets with `InexactError`).
 */
export function genTextInt(c: Choices): bigint {
  const negative = c.draw(1) === 1n;
  const k = c.draw(7);
  let n: bigint;
  if (k < 3n) n = c.draw(300);
  else if (k < 5n) n = (1n << at(INT_WIDTHS, c.draw(INT_WIDTHS.length - 1))) - 2n + c.draw(3);
  else if (k < 7n) n = c.draw((1n << c.draw(127)) - 1n);
  else return (1n << 127n) + c.draw((1n << 127n) - 1n);
  return signed(negative, n > 1n << 127n ? 1n << 127n : n);
}

/** `inttext`'s base: 2, 8, 10 or 16 (each its own writer in Julia), any from ±2 to ±62, or rarely one Julia refuses: 0, ±1, ±63, or past a word's 32 bits. */
export function genTextBase(c: Choices): bigint {
  const k = c.draw(15);
  if (k < 4n) return at([2n, 8n, 10n, 16n], k);
  if (k < 8n) return 2n + c.draw(60);
  if (k < 12n) return -2n - c.draw(60);
  if (k < 14n) return at([0n, 1n, -1n, 63n, -63n, 36n, 37n, -36n, -37n], c.draw(8));
  return signed(c.draw(1) === 1n, c.draw(1n << 40n));
}

/** `inttext`'s pad: 1 (the default) half the time, else 0 or below, up to 140, or rarely past numtext's limit of 2^30. */
export function genTextPad(c: Choices): bigint {
  const k = c.draw(15);
  if (k < 8n) return 1n;
  if (k < 10n) return -c.draw(5);
  if (k < 14n) return c.draw(140);
  return at([(1n << 30n) + 1n, 1n << 62n, -(1n << 62n)], c.draw(2));
}

/**
 * A signed power-of-two scale for a BigFloat: small, around a precision's width (where add's exact and
 * far paths meet), or near MPFR's exponent range of ±(2^62 - 1).
 */
export function genBfexp(c: Choices): bigint {
  const negative = c.draw(1) === 1n;
  const k = c.draw(3);
  let n: bigint;
  if (k === 0n) n = c.draw(8);
  else if (k === 1n) n = c.draw(700);
  else if (k === 2n) n = (1n << 62n) - 400n + c.draw(800);
  // Python's `c.draw(1 << 63 - 1)`, which is `1 << 62` (`-` binds tighter than `<<`).
  else n = c.draw(1n << 62n);
  return signed(negative, n);
}

/** `str`'s integer: one of genInt's, or one in eight of up to 80,000 bits, which fills a mantissa past a precision of 2^16 (#1572). */
export function genStrInt(c: Choices): bigint {
  if (c.draw(7) === 0n) {
    const negative = c.draw(1) === 1n;
    const n = c.draw((1n << c.draw(80000)) - 1n);
    return signed(negative, n);
  }
  return genInt(c);
}

/** `str`'s precision: one of genPrecision's, or one in eight just past 2^16 (#1572), where `to_text` writes the digits exactly or by Ziv's strategy. */
export function genStrPrecision(c: Choices): bigint {
  if (c.draw(7) === 0n) return 65537n + c.draw(8191);
  return genPrecision(c);
}

/**
 * `str`'s scale: one of genBfexp's, or one in four up to ±300,000, past 2^17 at any precision and past
 * twice a precision just past 2^16, where `to_text` turns from exact digits to Ziv's (#1572).
 */
export function genStrExp(c: Choices): bigint {
  if (c.draw(3) === 0n) {
    const n = c.draw(300000);
    return c.draw(1) === 1n ? -n : n;
  }
  return genBfexp(c);
}

/**
 * `exp`'s scale (#1449, #2175): mostly one that puts a·2^k between 2^-200 and the overflow near 2^62
 * (the integer has up to a few hundred bits), sometimes far out: past 2^65, where e^x overflows or
 * underflows, or below 2^-(2^12), where it is within an ulp of 1.
 */
export function genExpscale(c: Choices): bigint {
  const negative = c.draw(1) === 1n;
  const k = c.draw(3);
  if (k === 0n) return c.draw(16) - 8n;
  if (k === 1n) return -c.draw(400);
  if (k === 2n) return 60n - c.draw(40);
  return negative ? -(1n << 12n) - c.draw(1 << 20) : 60n + c.draw(1 << 20);
}

/**
 * `log`'s scale (#1449): mostly a small one, which with an integer near a power of two puts x near 1,
 * sometimes one far from 0, up to 2^24 either way.
 */
export function genLogscale(c: Choices): bigint {
  const k = c.draw(3);
  if (k === 0n) return c.draw(16) - 8n;
  if (k === 1n) return c.draw(800) - 400n;
  if (k === 2n) return -64n * c.draw(1) - c.draw(64);
  return (c.draw(1) * 2n - 1n) * c.draw(1 << 24);
}

/** Rounds of fuel for `log2` (#1449): 8 to 15, always enough at the generated precisions. */
export const genLogfuel = (c: Choices): bigint => 8n + c.draw(7);

export const GENERATORS: Record<string, Generator> = {
  bfmode: genBfmode,
  bfexp: genBfexp,
  expscale: genExpscale,
  logscale: genLogscale,
  logfuel: genLogfuel,
  f64: genF64,
  decexp: genDecexp,
  bigdecexp: genBigdecexp,
  strint: genStrInt,
  strprecision: genStrPrecision,
  strexp: genStrExp,
  floattext: genFloatText,
  f64text: genF64Text,
  zero: genZero,
  inttext: genIntText,
  intsigned: genIntSigned,
  intbits: genIntBits,
  intbase: genIntBase,
  textint: genTextInt,
  textbase: genTextBase,
  textpad: genTextPad,
};

export const CRATE: Crate = {
  driver: "//tests/drivers/bigfloat:bigfloat_driver",
  binary: "bazel-bin/tests/drivers/bigfloat/bigfloat_driver",
  ops: {
    frombig: ["int", "precision", "bfmode"],
    mul: ["int", "precision", "int", "precision", "precision", "bfmode"],
    ldexp: ["int", "precision", "bfexp", "precision", "bfmode"],
    add: ["int", "precision", "bfexp", "int", "precision", "bfexp", "precision", "bfmode"],
    sub: ["int", "precision", "bfexp", "int", "precision", "bfexp", "precision", "bfmode"],
    div: ["int", "precision", "bfexp", "int", "precision", "bfexp", "precision", "bfmode"],
    sqrt: ["int", "precision", "bfexp", "precision", "bfmode"],
    exp: ["int", "precision", "expscale", "precision", "bfmode"],
    log: ["int", "precision", "logscale", "precision", "bfmode"],
    log2: ["precision", "bfmode", "logfuel"],
    pi: ["precision", "bfmode", "logfuel"],
    atan: ["int", "precision", "logscale", "precision", "bfmode"],
    sin: ["int", "precision", "logscale", "precision", "bfmode"],
    cos: ["int", "precision", "logscale", "precision", "bfmode"],
    tan: ["int", "precision", "logscale", "precision", "bfmode"],
    fromf64: ["f64", "precision", "bfmode"],
    dec: ["int", "decexp", "precision", "bfmode"],
    decz: ["int", "bigdecexp", "precision", "bfmode"],
    parse: ["floattext", "precision", "bfmode"],
    intparse: ["inttext", "intsigned", "intbits", "intbase"],
    f64parse: ["f64text", "zero", "zero"],
    inttext: ["textint", "textbase", "textpad"],
    sci: ["int", "precision", "bfexp", "precision"],
    str: ["strint", "strprecision", "strexp"],
    toint: ["int", "precision", "bfexp", "bfmode"],
    tointf: ["f64", "precision", "bfmode"],
    cmp: ["int", "precision", "bfexp", "int", "precision", "bfexp"],
    cmpf: ["f64", "precision", "f64", "precision"],
    tof64: ["int", "precision", "bfexp", "bfmode"],
    fma: ["int", "precision", "bfexp", "int", "precision", "bfexp", "int", "precision", "bfexp", "precision", "bfmode"],
  },
};

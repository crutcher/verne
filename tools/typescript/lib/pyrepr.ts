/**
 * Python's `repr`, for ports whose output shows values as the Python tool printed them (#829): a
 * string's (`'a\n'`), a bytes object's (`b'\xff'`), lists and tuples of them and of integers, and a dict
 * of strings to integers. Also Python's number formats (`pyFixed`'s `.Nf` with ties to even, `pyRound`,
 * `pyRoundTo`'s `round(x, n)`, `pyThousands`'s `,`, `pyG`'s `g`, `pyFloatRepr`) and `json.dumps`
 * (`pyDumps`, with `PyFloat` for the numbers Python holds as floats), for ports whose files must stay
 * byte for byte.
 */

/** Python's `str.isprintable` on one character: not a control, format, surrogate, private-use,
 * unassigned or separator character, but the space. */
const PRINTABLE = /^[\p{L}\p{M}\p{N}\p{P}\p{S} ]$/u;

/** Python's `Path.suffix` of a file name: from its last dot, unless the name starts or ends there. */
export function pySuffix(name: string): string {
  const i = name.lastIndexOf(".");
  return i > 0 && i < name.length - 1 ? name.slice(i) : "";
}

/** Python's `repr` of a string. */
export function pyRepr(s: string): string {
  const quote = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = quote;
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    if (ch === "\\" || ch === quote) out += `\\${ch}`;
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (PRINTABLE.test(ch)) out += ch;
    else if (c < 0x100) out += `\\x${c.toString(16).padStart(2, "0")}`;
    else if (c < 0x10000) out += `\\u${c.toString(16).padStart(4, "0")}`;
    else out += `\\U${c.toString(16).padStart(8, "0")}`;
  }
  return out + quote;
}

/** Python's `repr` of a bytes object. */
export function pyBytesRepr(bytes: Uint8Array | number[]): string {
  const bs = [...bytes];
  const quote = bs.includes(0x27) && !bs.includes(0x22) ? '"' : "'";
  let out = "b" + quote;
  for (const b of bs) {
    const ch = String.fromCharCode(b);
    if (ch === "\\" || ch === quote) out += `\\${ch}`;
    else if (b === 0x0a) out += "\\n";
    else if (b === 0x0d) out += "\\r";
    else if (b === 0x09) out += "\\t";
    else if (b < 0x20 || b >= 0x7f) out += `\\x${b.toString(16).padStart(2, "0")}`;
    else out += ch;
  }
  return out + quote;
}

export type PyValue = string | number | PyValue[] | { tuple: PyValue[] };

/** A tuple, for `pyValue`. */
export const tuple = (...items: PyValue[]): PyValue => ({ tuple: items });

/** Python's `repr` of a list, tuple, string or integer, as `print` shows a list of tuples. */
export function pyValue(v: PyValue): string {
  if (typeof v === "string") return pyRepr(v);
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return `[${v.map(pyValue).join(", ")}]`;
  const items = v.tuple.map(pyValue);
  return items.length === 1 ? `(${items[0]},)` : `(${items.join(", ")})`;
}

/** Python's `repr` of a dict of strings to integers, as `print` shows one: `{'a': 1, 'b': 2}`, in insertion order. */
export function pyDict(entries: Iterable<[string, number]>): string {
  return `{${[...entries].map(([k, v]) => `${pyRepr(k)}: ${v}`).join(", ")}}`;
}

/** Python's `format(x, ".Nf")`: the nearest, and a tie (exact in binary) to the even digit. */
export function pyFixed(x: number, digits = 0): string {
  const scale = 10 ** digits;
  const scaled = x * scale;
  const floor = Math.floor(scaled);
  const rounded = scaled - floor === 0.5 ? (floor % 2 === 0 ? floor : floor + 1) : Math.round(scaled);
  return (rounded / scale).toFixed(digits);
}

/** Python's `round(x)`, to an integer: a tie to the even one. */
export const pyRound = (x: number) => Number(pyFixed(x, 0));

/** Python's `format(n, ",")` of an integer: its digits in threes, by commas. */
export const pyThousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** A number Python holds as a float, so that `pyDumps` writes it as Python's `repr` does (`1.0`, `1e-05`). */
export class PyFloat {
  constructor(readonly value: number) {}
  toJSON(): number { return this.value; }
}

/** Python's `repr` of a float: the shortest digits that read back (as JavaScript's), in fixed notation
 * for exponents -4 to 15 with `.0` on a whole number, else as `1.5e-05` or `1e+16`. */
export function pyFloatRepr(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (x === 0) return Object.is(x, -0) ? "-0.0" : "0.0";
  const [mant = "", exp = "0"] = x.toExponential().split("e");
  const e = Number(exp);
  const neg = mant.startsWith("-");
  const digits = mant.replace("-", "").replace(".", "");
  let out: string;
  if (e < -4 || e >= 16) {
    out = `${digits[0]}${digits.length > 1 ? `.${digits.slice(1)}` : ""}e${e < 0 ? "-" : "+"}${String(Math.abs(e)).padStart(2, "0")}`;
  } else if (e < 0) {
    out = `0.${"0".repeat(-e - 1)}${digits}`;
  } else {
    const whole = digits.slice(0, e + 1).padEnd(e + 1, "0");
    const frac = digits.slice(e + 1);
    out = `${whole}.${frac || "0"}`;
  }
  return neg ? `-${out}` : out;
}

/** Python's `round(x, digits)` of a float: the exact binary value rounded to `digits` decimals, a tie
 * (exact in binary) to the even digit. (`pyFixed` scales first, which can move a value onto a tie.) */
export function pyRoundTo(x: number, digits: number): number {
  if (!Number.isFinite(x) || Math.abs(x) >= 1e21) return x;
  const exact = Math.abs(x).toFixed(100);
  const dot = exact.indexOf(".");
  const kept = exact.slice(0, dot) + exact.slice(dot + 1, dot + 1 + digits);
  const rest = exact.slice(dot + 1 + digits);
  const up = rest[0]! > "5" || (rest[0] === "5" && (/[1-9]/.test(rest.slice(1)) || Number(kept.at(-1)) % 2 === 1));
  const text = (BigInt(kept) + (up ? 1n : 0n)).toString().padStart(digits + 1, "0");
  const value = Number(digits ? `${text.slice(0, -digits)}.${text.slice(-digits)}` : text);
  return x < 0 || Object.is(x, -0) ? -value : value;
}

/** Python's `format(x, "g")`: six significant digits, trailing zeros dropped, an exponent from 1e+06 or
 * below 1e-04. */
export function pyG(x: number): string {
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  if (!Number.isFinite(x)) return Number.isNaN(x) ? "nan" : x > 0 ? "inf" : "-inf";
  const [mant = "", exp = "0"] = x.toExponential(5).split("e");
  const e = Number(exp);
  const strip = (s: string) => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);
  if (e < -4 || e >= 6) return `${strip(mant)}e${e < 0 ? "-" : "+"}${String(Math.abs(e)).padStart(2, "0")}`;
  return strip(x.toFixed(Math.max(0, 5 - e)));
}

/**
 * Python's `json.dumps` of JSON data (strings, integers, `PyFloat`s, booleans, null, lists and dicts):
 * `", "` and `": "` between items, or with `indent` a line an item (`indent: 0` too), or the
 * `separators` given (`[",", ":"]` for the compact form); with `ensureAscii` (Python's default) every
 * character outside printable ASCII as `\uXXXX`, else as itself (`ensure_ascii=False`).
 */
export function pyDumps(value: unknown, opts: { indent?: number; ensureAscii?: boolean; separators?: [string, string] } = {}): string {
  const [item, key] = opts.separators ?? (opts.indent === undefined ? [", ", ": "] : [",", ": "]);
  const text = dump(value, opts.indent, item, key, 0);
  // Python escapes DEL (U+007F) too.
  return opts.ensureAscii ? text.replace(/[^\x00-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`) : text;
}

function dump(v: unknown, indent: number | undefined, item: string, key: string, depth: number): string {
  if (v instanceof PyFloat) return pyFloatRepr(v.value);
  if (v === undefined) return "null";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  const list = Array.isArray(v);
  const parts = list
    ? v.map((x) => dump(x, indent, item, key, depth + 1))
    : Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}${key}${dump(x, indent, item, key, depth + 1)}`);
  const [open, close] = list ? ["[", "]"] : ["{", "}"];
  if (!parts.length) return open + close;
  if (indent === undefined) return open + parts.join(item) + close;
  const inner = `\n${" ".repeat(indent * (depth + 1))}`;
  return `${open}${inner}${parts.join(item + inner)}\n${" ".repeat(indent * depth)}${close}`;
}

/**
 * Python's `repr`, for ports whose output shows values as the Python tool printed them (#829): a
 * string's (`'a\n'`), a bytes object's (`b'\xff'`), lists and tuples of them and of integers, and a dict
 * of strings to integers. Also Python's number formats (`pyFixed`'s `.Nf` with ties to even, `pyRound`,
 * `pyThousands`'s `,`) and `json.dumps` (`pyDumps`), for ports whose files must stay byte for byte.
 */

/** Python's `str.isprintable` on one character: not a control, format, surrogate, private-use,
 * unassigned or separator character, but the space. */
const PRINTABLE = /^[\p{L}\p{M}\p{N}\p{P}\p{S} ]$/u;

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

/**
 * Python's `json.dumps` of JSON data (strings, integers, booleans, null, lists and dicts): `", "` and
 * `": "` between items, or with `indent` a line an item; with `ensureAscii` (Python's default) every
 * character past ASCII as `\uXXXX`, else as itself (`ensure_ascii=False`).
 */
export function pyDumps(value: unknown, opts: { indent?: number; ensureAscii?: boolean } = {}): string {
  // `indent=0` puts each item on its own line, unindented; JSON.stringify takes 0 as no indent at all.
  const text = opts.indent === undefined ? flat(value) : opts.indent === 0 ? lines(value) : JSON.stringify(value, null, opts.indent);
  return opts.ensureAscii ? text.replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`) : text;
}

function lines(v: unknown): string {
  if (Array.isArray(v)) return v.length ? `[\n${v.map(lines).join(",\n")}\n]` : "[]";
  if (v !== null && typeof v === "object") {
    const e = Object.entries(v);
    return e.length ? `{\n${e.map(([k, x]) => `${JSON.stringify(k)}: ${lines(x)}`).join(",\n")}\n}` : "{}";
  }
  return JSON.stringify(v);
}

function flat(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(flat).join(", ")}]`;
  if (v !== null && typeof v === "object") return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${flat(x)}`).join(", ")}}`;
  return JSON.stringify(v);
}

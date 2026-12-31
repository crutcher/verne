/**
 * The `structure` relation of the conformance harness (#1537; ADR 0008's Relation class;
 * docs/design/fidelity.md, "Comparing output"): two outputs agree when they print the same values,
 * whatever order an unordered container printed them in.
 *
 * Julia's `show` writes a value as Julia syntax. `readValue` reads a line of that syntax into a tree,
 * `canonical` sorts the elements of `Dict`, `IdDict` and `Set`, and `structureAgree` compares two
 * outputs line by line: a line that is a value on both sides by its tree, and any other line byte for
 * byte. A line that is a value on one side only is a difference.
 *
 * What a value line may hold (`show`'s output for the values the corpus uses):
 * - integers, with a sign (`-5`), and unsigned ones in hex (`0x01`: its digits give its type);
 * - floats as `show` writes them (`1.0`, `1.0e-5`, `1.5f0`, `-0.0`, `Inf`, `NaN`, `Inf32`, `NaN16`);
 * - `true`, `false`, `nothing`, `missing`;
 * - strings and characters, with Julia's escapes; symbols (`:a`, `:+`);
 * - tuples, named tuples (`(a = 1,)`), pairs (`a => b`), vectors (`[1, 2]`, `Int64[]`, `Any[1]`);
 * - names and type expressions (`Int64`, `Vector{Int64}`, `Main.P`, `var"#1#2"`);
 * - calls of those (`Dict("a" => 1)`, `Set([1, 2])`, `P{Int64}(1, 2.0)`).
 * Anything else (a matrix, a range, arithmetic) is not a value line, and is compared as text.
 *
 * Spaces between a value's parts aren't part of it (`Dict{K,V}` is `Dict{K, V}`: Julia's versions differ
 * there); spaces before or after the line are, and make it text.
 *
 * The relation is exact on values: a float is its bits at its type (so `1.0` is `1.0e0`, and the next
 * float isn't), an integer is its value at its kind (`0x01` isn't `1`), and a vector, a tuple and a
 * struct's fields keep their order. There is no tolerance in it.
 *
 * `dump` writes a tree as text. `tools/julia/structure_trees.jl` writes the same text from Julia's own
 * `Meta.parse`, and `compare.ts structure-check` holds the reader sound against it: every line the
 * reader reads as a value, of `tests/conformance/structure_cases.txt` and of every `structure`
 * expectation, Julia's parser reads as the same tree. The reader reads fewer spellings than Julia
 * (`1e5`, `1_000` and `0b101` are text here, since `show` writes none of them): a line left as text is
 * compared byte for byte, which is the stricter comparison.
 */

/** A tree: its head, the text of a leaf, and its parts. */
export type Node = { head: string; text?: string; args: Node[] };

const leaf = (head: string, text?: string): Node => (text === undefined ? { head, args: [] } : { head, text, args: [] });
const node = (head: string, ...args: Node[]): Node => ({ head, args });

/** A tree as text: `(head text part...)`. Equal trees have equal text. */
export function dump(n: Node): string {
  const parts = [n.head, ...(n.text === undefined ? [] : [n.text]), ...n.args.map(dump)];
  return `(${parts.join(" ")})`;
}

const hex = (bytes: number[] | Uint8Array) => (bytes.length === 0 ? "-" : [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(""));
const utf8 = (s: string) => [...new TextEncoder().encode(s)];

/** A name Julia writes bare: letters, digits, `_` and `!`, not starting with a digit. */
const PLAIN = /^[\p{L}_][\p{L}\p{N}_!]*$/u;

/** A name's leaf: its text if it is a plain name, else its bytes in hex (after `#`). */
const named = (head: string, name: string): Node => leaf(head, PLAIN.test(name) ? name : `#${hex(utf8(name))}`);

/** The unsigned bit pattern of `x` rounded to a float of `width` bits (32 or 64). */
export function floatBits(x: number, width: 32 | 64): bigint {
  const view = new DataView(new ArrayBuffer(8));
  if (width === 32) {
    view.setFloat32(0, Math.fround(x));
    return BigInt(view.getUint32(0));
  }
  view.setFloat64(0, x);
  return view.getBigUint64(0);
}

const floatLeaf = (width: 16 | 32 | 64, bits: bigint): Node => leaf(`f${width}`, bits.toString(16).padStart(width / 4, "0"));

/** `Inf` and `NaN` of each width, as Julia names them. */
const SPECIAL: Record<string, [16 | 32 | 64, bigint]> = {
  Inf: [64, 0x7ff0000000000000n],
  NaN: [64, 0x7ff8000000000000n],
  Inf32: [32, 0x7f800000n],
  NaN32: [32, 0x7fc00000n],
  Inf16: [16, 0x7c00n],
  NaN16: [16, 0x7e00n],
};

/** A number's leaf with its sign changed, or null for a tree that isn't a number `show` writes a sign on. */
function negated(n: Node): Node | null {
  if (n.head === "int") return leaf("int", (-BigInt(n.text ?? "0")).toString());
  const m = /^f(16|32|64)$/.exec(n.head);
  if (m) {
    const width = Number(m[1]) as 16 | 32 | 64;
    return floatLeaf(width, BigInt(`0x${n.text}`) ^ (1n << BigInt(width - 1)));
  }
  return null;
}

/** A line that isn't a value: where reading stopped. */
class NotValue extends Error {}

const OPERATOR = /^[+\-*\/\\^<>=!~&|%÷⊻]+/u;
const IDENT = /^[\p{L}_][\p{L}\p{N}_!]*/u;

class Reader {
  i = 0;
  /** How many characters the last quoted text held: each code point written out, and each escape, is one. */
  units = 0;
  constructor(readonly s: string) {}

  fail(): never {
    throw new NotValue(`at ${this.i}`);
  }
  space(): void {
    while (this.s[this.i] === " ") this.i++;
  }
  /** Takes `text` if it is next (after spaces). */
  take(text: string): boolean {
    this.space();
    if (!this.s.startsWith(text, this.i)) return false;
    this.i += text.length;
    return true;
  }
  expect(text: string): void {
    if (!this.take(text)) this.fail();
  }
  match(re: RegExp): string | null {
    const m = re.exec(this.s.slice(this.i));
    if (!m) return null;
    this.i += m[0].length;
    return m[0];
  }

  /** `a => b`, right to left, as Julia groups it. */
  expr(): Node {
    const left = this.unary();
    this.space();
    if (this.s.startsWith("=>", this.i)) {
      this.i += 2;
      return node("pair", left, this.expr());
    }
    return left;
  }

  unary(): Node {
    this.space();
    if (this.s[this.i] === "-") {
      this.i++;
      // A sign is written against its number.
      if (this.s[this.i] === " ") this.fail();
      const n = negated(this.postfix());
      return n ?? this.fail();
    }
    return this.postfix();
  }

  /** A primary, then what a name can take: `{...}`, `.name`, `[...]`, and one call. */
  postfix(): Node {
    let n = this.primary();
    const nameLike = () => n.head === "name" || n.head === "curly" || n.head === "dot";
    for (;;) {
      const c = this.s[this.i];
      if (c === "{" && (n.head === "name" || n.head === "dot")) {
        this.i++;
        n = node("curly", n, ...this.list("}"));
      } else if (c === "." && (n.head === "name" || n.head === "dot")) {
        this.i++;
        n = node("dot", n, named("name", this.name() ?? this.fail()));
      } else if (c === "[" && nameLike()) {
        this.i++;
        return node("ref", n, ...this.list("]"));
      } else if (c === "(" && nameLike()) {
        this.i++;
        return node("call", n, ...this.list(")"));
      } else {
        return n;
      }
    }
  }

  /** Expressions separated by commas, up to `close`. A trailing comma is allowed. */
  list(close: string): Node[] {
    const out: Node[] = [];
    if (this.take(close)) return out;
    for (;;) {
      out.push(this.expr());
      if (this.take(close)) return out;
      this.expect(",");
      if (this.take(close)) return out;
    }
  }

  /** A name: plain, or `var"..."`. */
  name(): string | null {
    if (this.s.startsWith('var"', this.i)) {
      this.i += 3;
      return new TextDecoder().decode(new Uint8Array(this.quoted('"')));
    }
    return this.match(IDENT);
  }

  primary(): Node {
    this.space();
    const c = this.s[this.i];
    if (c === undefined) this.fail();
    if (c >= "0" && c <= "9") return this.number();
    if (c === '"') return leaf("str", hex(this.quoted('"')));
    if (c === "'") {
      const bytes = this.quoted("'");
      // One character: one code point written out, or one escape.
      if (this.units !== 1) this.fail();
      return leaf("char", hex(bytes));
    }
    if (c === ":") {
      this.i++;
      // `:a`, `:+`, and an operator in parentheses, `:(==)`, as `show` writes some.
      if (this.s[this.i] === "(") {
        this.i++;
        const operator = this.match(OPERATOR) ?? this.fail();
        if (this.s[this.i] !== ")") this.fail();
        this.i++;
        return named("sym", operator);
      }
      const name = this.name() ?? this.match(OPERATOR) ?? this.fail();
      return named("sym", name);
    }
    if (c === "[") {
      this.i++;
      return node("vect", ...this.list("]"));
    }
    if (c === "(") {
      this.i++;
      return this.parens();
    }
    const name = this.name() ?? this.fail();
    if (name === "true" || name === "false") return leaf("bool", name);
    if (name === "nothing" || name === "missing") return leaf(name);
    const special = SPECIAL[name];
    if (special) return floatLeaf(special[0], special[1]);
    return named("name", name);
  }

  /** After `(`: a tuple, a named tuple, or one expression in parentheses. */
  parens(): Node {
    const out: Node[] = [];
    let comma = false;
    let keyword = false;
    if (this.take(")")) return node("tuple");
    for (;;) {
      const start = this.i;
      this.space();
      const name = this.name();
      this.space();
      if (name !== null && this.s[this.i] === "=" && this.s[this.i + 1] !== ">" && this.s[this.i + 1] !== "=") {
        this.i++;
        out.push(node("kw", named("name", name), this.expr()));
        keyword = true;
      } else {
        this.i = start;
        out.push(this.expr());
      }
      if (this.take(")")) break;
      this.expect(",");
      comma = true;
      if (this.take(")")) break;
    }
    // `(x)` is `x`; `(x,)` and `(a = 1,)` are tuples. `(a = 1)` is an assignment, which `show` never writes.
    if (!comma) return keyword ? this.fail() : (out[0] as Node);
    return node("tuple", ...out);
  }

  number(): Node {
    const hexDigits = this.match(/^0x[0-9a-f]+/);
    if (hexDigits !== null) {
      const digits = hexDigits.length - 2;
      const bits = [8, 16, 32, 64, 128].find((b) => b >= 4 * digits);
      if (bits === undefined) this.fail();
      this.after();
      return leaf("uint", `${bits} ${BigInt(hexDigits).toString()}`);
    }
    const float = this.match(/^\d+\.\d+(?:[ef]-?\d+)?/);
    if (float !== null) {
      this.after();
      const f = float.indexOf("f");
      if (f >= 0) return floatLeaf(32, floatBits(Number(`${float.slice(0, f)}e${float.slice(f + 1)}`), 32));
      return floatLeaf(64, floatBits(Number(float), 64));
    }
    const int = this.match(/^\d+/) ?? this.fail();
    this.after();
    return leaf("int", BigInt(int).toString());
  }

  /** A number ends at something that can't continue it: `1.0.0`, `12abc` and `1e5` aren't numbers here. */
  after(): void {
    const c = this.s[this.i];
    if (c !== undefined && /[\p{L}\p{N}_.]/u.test(c)) this.fail();
  }

  /** A quoted text's bytes, from its opening quote to its closing one, with Julia's escapes read. */
  quoted(quote: string): number[] {
    if (this.s[this.i] !== quote) this.fail();
    this.i++;
    const out: number[] = [];
    this.units = -1;
    for (;;) {
      this.units++;
      const c = this.s[this.i];
      if (c === undefined) this.fail();
      if (c === quote) {
        this.i++;
        return out;
      }
      if (c !== "\\") {
        // A bare `$` would be interpolation, which `show` always escapes.
        if (c === "$" && quote === '"') this.fail();
        const point = this.s.codePointAt(this.i) as number;
        const text = String.fromCodePoint(point);
        out.push(...utf8(text));
        this.i += text.length;
        continue;
      }
      this.i++;
      const e = this.s[this.i];
      if (e === undefined) this.fail();
      this.i++;
      const simple: Record<string, number> = { n: 10, t: 9, r: 13, e: 27, a: 7, b: 8, f: 12, v: 11, "\\": 92, '"': 34, "'": 39, $: 36 };
      const byte = simple[e];
      if (byte !== undefined) {
        out.push(byte);
      } else if (e === "x") {
        const digits = this.match(/^[0-9a-fA-F]{1,2}/) ?? this.fail();
        out.push(Number.parseInt(digits, 16));
      } else if (e === "u" || e === "U") {
        const digits = this.match(e === "u" ? /^[0-9a-fA-F]{1,4}/ : /^[0-9a-fA-F]{1,8}/) ?? this.fail();
        const point = Number.parseInt(digits, 16);
        if (point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff)) this.fail();
        out.push(...utf8(String.fromCodePoint(point)));
      } else if (e >= "0" && e <= "7") {
        this.i--;
        const digits = this.match(/^[0-7]{1,3}/) as string;
        const value = Number.parseInt(digits, 8);
        if (value > 255) this.fail();
        out.push(value);
      } else {
        this.fail();
      }
    }
  }
}

/** The tree of a line that is one value in `show`'s syntax, or null for any other line. */
export function readValue(line: string): Node | null {
  // A value starts and ends its line: an indented line is text, where the indent is compared.
  if (line.startsWith(" ") || line.endsWith(" ")) return null;
  const r = new Reader(line);
  try {
    const n = r.expr();
    r.space();
    return r.i === line.length ? n : null;
  } catch (e) {
    if (e instanceof NotValue) return null;
    throw e;
  }
}

/** The containers whose printed order isn't part of their value. */
const UNORDERED = new Set(["Dict", "IdDict", "Set"]);

/** The name a call's head ends in: `Dict` for `Dict`, `Dict{K, V}` and `Base.Dict{K, V}`. */
function headName(n: Node): string | null {
  if (n.head === "name") return n.text ?? null;
  if (n.head === "curly") return headName(n.args[0] as Node);
  if (n.head === "dot") return headName(n.args[1] as Node);
  return null;
}

const byDump = (a: Node, b: Node) => {
  const x = dump(a);
  const y = dump(b);
  return x < y ? -1 : x > y ? 1 : 0;
};

/**
 * A tree with each unordered container's elements in one order: a `Dict`'s or `IdDict`'s arguments,
 * and the elements of the vector a `Set` is written with (`Set([1, 2])`), sorted by their text.
 * Everything else keeps its order.
 */
export function canonical(n: Node): Node {
  const args = n.args.map(canonical);
  if (n.head === "call") {
    const name = headName(args[0] as Node);
    if (name !== null && UNORDERED.has(name)) {
      const [head, ...rest] = args as [Node, ...Node[]];
      if (name !== "Set") return { ...n, args: [head, ...rest.sort(byDump)] };
      const only = rest[0];
      if (rest.length === 1 && only !== undefined && only.head === "vect") return { ...n, args: [head, { ...only, args: [...only.args].sort(byDump) }] };
      if (rest.length === 1 && only !== undefined && only.head === "ref") {
        const [type, ...elements] = only.args as [Node, ...Node[]];
        return { ...n, args: [head, { ...only, args: [type, ...elements.sort(byDump)] }] };
      }
    }
  }
  return { ...n, args };
}

/**
 * The structure relation: whether `actual` agrees with `expected`, or the first difference. Line by
 * line: two value lines agree when their canonical trees are equal, two other lines when their bytes
 * are, and a value line never agrees with a line that isn't one.
 */
export function structureAgree(expected: string, actual: string): string | null {
  if (expected.endsWith("\n") !== actual.endsWith("\n")) return `only ${expected.endsWith("\n") ? "the expectation" : "the output"} ends with a newline`;
  const lines = (s: string) => (s.endsWith("\n") ? s.slice(0, -1) : s).split("\n");
  const e = lines(expected);
  const a = lines(actual);
  for (let i = 0; i < Math.max(e.length, a.length); i++) {
    const x = e[i];
    const y = a[i];
    if (x === undefined || y === undefined) return `line ${i + 1}: ${x === undefined ? "more" : "fewer"} lines than expected`;
    if (x === y) continue;
    const p = readValue(x);
    const q = readValue(y);
    if (p === null && q === null) return `line ${i + 1}: expected ${JSON.stringify(x)}, got ${JSON.stringify(y)}`;
    if (p === null || q === null) return `line ${i + 1}: ${p === null ? "expected text, got a value" : "expected a value, got text"}: ${JSON.stringify(x)} against ${JSON.stringify(y)}`;
    if (dump(canonical(p)) !== dump(canonical(q))) return `line ${i + 1}: the values differ: ${JSON.stringify(x)} against ${JSON.stringify(y)}`;
  }
  return null;
}

/**
 * The relation on bytes, each side a `latin1` string (a character a byte, as compare.ts holds output).
 * An output that isn't UTF-8 has no value lines: the two are then compared byte for byte.
 */
export function structureAgreeBytes(expected: string, actual: string): string | null {
  const text = (s: string) => {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.from(s, "latin1"));
    } catch {
      return null;
    }
  };
  const e = text(expected);
  const a = text(actual);
  if (e === null || a === null) return expected === actual ? null : "the bytes differ, and one side isn't UTF-8, so no line is read as a value";
  return structureAgree(e, a);
}

/**
 * Julia syntax trees as data (#746, #747, #748; ported from `tools/python/jtree.py`, #829, #1818): the
 * form the tools share, JuliaSyntax's `SyntaxNode` S-expression, with each leaf's kind when it is known,
 * and the printer that writes a tree as Julia source with a drawn layout.
 *
 *     (call-i
 *       x::Identifier
 *       +::Identifier
 *       1::Integer)
 *
 * It holds the forms (`Leaf`, `Node`, `write`, `oneLine`, and `read` and `treeLines` back), the printer
 * (`source`, with the `doc`, `macrocall` and `::-pre` forms that lowering's programs print, #2507) that
 * `jtree_check.ts` uses, and the templates (`atom`, `template`) that difftest's generators build their trees
 * with (#1989). `tools/python/jtree.py`, whose last users were the generators in Python, is gone (#829).
 * The printer draws its choices in the order the Python one drew them, so a seed gives the source it gave
 * (`jtree_check_testdata/seed1.txt`).
 */

export class Leaf {
  constructor(
    readonly text: string,
    readonly kind: string | null = null,
  ) {}
}

export class Node {
  constructor(
    readonly head: string,
    readonly children: readonly Tree[] = [],
  ) {}
}

export type Tree = Leaf | Node;

/** A tree with no source, or with a form that the printer doesn't write. */
export class PrintError extends Error {}

const leafText = (leaf: Leaf) => (leaf.kind === null ? leaf.text : `${leaf.text}::${leaf.kind}`);

/** The tree's lines, one node on each, the last of each node carrying its closing `)`. */
export function lines(tree: Tree, indent = 0): string[] {
  const pad = "  ".repeat(indent);
  if (tree instanceof Leaf) return [pad + leafText(tree)];
  const out = [pad + "(" + tree.head];
  for (const child of tree.children) out.push(...lines(child, indent + 1));
  out[out.length - 1] += ")";
  return out;
}

/** The tree in the one-node-per-line form, ending in a newline, as `tree.jl` writes it. */
export const write = (tree: Tree) => lines(tree).join("\n") + "\n";

/** Text that isn't a tree in the one-node-per-line form. */
export class TreeError extends Error {}

// A leaf's kind, after its text: `::` and a name (`Identifier`, `Integer`, `String`, `Char`, `Float`).
const KIND = /^([\s\S]*)::([A-Za-z][A-Za-z0-9_]*)$/;

function depth(line: string, number: number): number {
  const spaces = line.length - line.replace(/^ +/, "").length;
  if (spaces % 2 !== 0) throw new TreeError(`line ${number}: odd indentation (${spaces} spaces)`);
  return spaces / 2;
}

/**
 * The tree at the start of `text`, in the one-node-per-line form; lines after it are ignored.
 * `kinds`: true reads `::Kind` after each leaf, false reads leaves as written, null (the default) takes a
 * kind when a leaf ends in one.
 */
export function read(text: string, kinds: boolean | null = null): Tree {
  const rows = text.split("\n");
  if (!(rows[0] ?? "").startsWith("(")) throw new TreeError("line 1: a tree starts with `(`");
  // The tree's lines: the root's, then every line indented under it. The root is the only node at depth 0,
  // so the first line back at depth 0 (or an empty one) is past the tree.
  const depths = [depth(rows[0] as string, 1)];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] as string;
    if (!row || !row.startsWith(" ")) break;
    depths.push(depth(row, i + 1));
  }
  const count = depths.length;
  // Build: each line, the closers it carries, then its node.
  const stack: Tree[][] = [[]];  // the children gathered at each open level
  const heads: string[] = [];
  for (let i = 0; i < count; i++) {
    let row = (rows[i] as string).replace(/^ +/, "");
    const d = depths[i] as number;
    const next = i + 1 < count ? (depths[i + 1] as number) : 0;
    const opens = row.startsWith("(");
    const closers = (opens ? d + 1 : d) - next;
    if (closers < 0) throw new TreeError(`line ${i + 1}: indentation skips a level`);
    if (closers > 0) {
      if (!row.endsWith(")".repeat(closers))) throw new TreeError(`line ${i + 1}: expected ${closers} closing \`)\``);
      row = row.slice(0, row.length - closers);
    }
    if (opens) {
      heads.push(row.slice(1));
      stack.push([]);
    } else {
      const m = kinds === false ? null : KIND.exec(row);
      if (m === null && kinds === true) throw new TreeError(`line ${i + 1}: a leaf without its kind: ${JSON.stringify(row)}`);
      (stack[stack.length - 1] as Tree[]).push(m === null ? new Leaf(row) : new Leaf(m[1] as string, m[2] as string));
    }
    for (let k = 0; k < closers; k++) {
      const node = new Node(heads.pop() as string, stack.pop() as Tree[]);
      (stack[stack.length - 1] as Tree[]).push(node);
    }
  }
  if (stack.length !== 1 || stack[0]?.length !== 1 || heads.length > 0) throw new TreeError("the tree isn't closed");
  return stack[0][0] as Tree;
}

/** How many lines of `text` the tree at its start takes (the rest are `tree.jl`'s diagnostics). */
export const treeLines = (text: string) => lines(read(text, false)).length;

// Python's whitespace, for `str.strip`.
const SPACE = String.raw`[\t\n\v\f\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]`;
const STRIP = new RegExp(`^${SPACE}+|${SPACE}+$`, "gu");

/** The tree on one line, as JuliaSyntax shows it: the lines joined by single spaces. */
export const oneLine = (tree: Tree) =>
  lines(tree)
    .map((l) => l.replace(STRIP, ""))
    .join(" ");

// ---- Printing trees as source (#748)
//
// `source(tree, draw)` writes Julia source that JuliaSyntax parses back to `tree` (a tree that isn't a
// `toplevel` reads back as the one statement of one), or raises `PrintError`. Parentheses around an
// expression don't appear in a tree, so the printer adds them where precedence needs them and, with
// `draw`, now and then where it doesn't. So do spaces around an infix operator. A few choices do show in
// the tree and belong to it, not to the layout: `;` between statements (`toplevel-;`), a tuple's
// parentheses (`tuple-p`), the short form of a function (`function-=`), and `-1` (a literal) against
// `-(1)` (`call-pre`).

/** Julia's binary operators by precedence, lowest first (JuliaSyntax's PREC_* order), right associativity marked. */
const LEVELS: [string[], boolean][] = [
  [["<|"], true],
  [["|>"], false],
  [[":"], false],
  [["+", "-", "|", "⊻", "++"], false],
  [["*", "/", "÷", "%", "&", "\\"], false],
  [["//"], false],
  [["<<", ">>", ">>>"], false],
  [["^"], true],
];
export const PREC = new Map<string, number>();
const RIGHT = new Set<string>();
LEVELS.forEach(([ops, right], n) => {
  for (const op of ops) {
    PREC.set(op, 20 + 2 * n);
    if (right) RIGHT.add(op);
  }
});
const NARY = new Set(["+", "*", "++", ":"]);
export const COMPARISON = new Set(["==", "!=", "≠", "===", "!==", "<", "<=", "≤", ">", ">=", "≥", "<:", ">:", "in", "isa"]);
/** The operators that are prefix ones too: `+(a)` is a prefix call, and only `+(a, b)` a call by name. */
export const PREFIX = new Set(["+", "-", "!", "~", "√", "∛", "∜", "¬", "&", "::", "<:", ">:"]);
const prec = (op: string) => {
  const p = PREC.get(op);
  if (p === undefined) throw new Error(`KeyError: '${op}'`);
  return p;
};
// Precedences of the forms that aren't binary calls. `=>` is between assignment and `?`, far below the
// other binary calls. A prefix operator binds tighter than `*` and looser than `^` (`-x ^ 2` is
// `-(x ^ 2)`).
const [P_ASSIGN, P_PAIR, P_COND, P_OR, P_AND, P_COMPARE, P_DECL, P_ATOM] = [1, 2, 3, 5, 6, 7, 45, 50];
PREC.set("=>", P_PAIR);
RIGHT.add("=>");
const P_UNARY = prec("^") - 1;
// `a + b...` splats the sum, and `a < b...` compares with a splat: what `...` follows binds at least as
// a range does.
const P_SPLAT = prec(":") - 1;
/** The operators of a `call-i`. `a <: b` isn't one: it reads as `(<: a b)`. */
const INFIX = new Set([...PREC.keys(), ...COMPARISON].filter((op) => op !== "<:" && op !== ">:"));
/** Those of a `call-pre`: `&a`, `::a` and `<:a` have heads of their own. */
const CALL_PRE = new Set([...PREFIX].filter((op) => !["&", "::", "<:", ">:"].includes(op)));
/** Those of `op=`. */
const UPDATE = new Set(["+", "-", "*", "/", "//", "\\", "^", "÷", "%", "<<", ">>", ">>>", "&", "|", "⊻"]);
/** Those that can be a name, as in `f(+)` or `==(a, b)`: an operand elsewhere is bracketed, `(+) * a`. */
const OPERATORS = new Set([...INFIX, ...CALL_PRE].filter((op) => ![":", "&", "in", "isa"].includes(op)));
/** Words that no name can be. `public` alone on a line is the start of a declaration. */
const KEYWORDS = new Set(
  ("baremodule begin break catch const continue do else elseif end export false finally for " +
    "function global if import let local macro module public quote return struct true try using while").split(" "),
);
// The only spellings that read back as the same leaf: Julia shows a literal's value, not its source.
// (A float's is `juliaFloat`'s.)
const LITERALS = new Map<string | null, RegExp>([
  ["Integer", /^(?:0|-?[1-9][0-9]*)$/],
  ["Bool", /^(?:true|false)$/],
  ["HexInt", /^0x(?:[0-9a-f]{2}|[0-9a-f]{4}|[0-9a-f]{8}|[0-9a-f]{16}|[0-9a-f]{32})$/],
  ["Float32", /^-?(?:0|[1-9][0-9]{0,2})\.(?:0|[0-9]{0,2}[1-9])f0$/],
]);
const QUOTED = { Char: /^'(?:[^'\\]|\\[abefnrtv\\'])'$/u, String: /^"(?:[^"\\$]|\\[abefnrtv\\"$])*"$/u };
/** The fewest and most children of each head: the printer writes no more, so another would be lost. */
const ARITY = new Map<string, [number, number]>(
  Object.entries({
    call: [1, Infinity], "call-i": [3, Infinity], "call-pre": [2, 2], comparison: [5, Infinity], curly: [1, Infinity],
    ref: [1, Infinity], "=": [2, 2], "op=": [3, 3], "?": [3, 3], "||": [2, 2], "&&": [2, 2], "::-i": [2, 2],
    "<:": [2, 2], ">:": [2, 2], "<:-pre": [1, 1], ">:-pre": [1, 1], "...": [1, 1], "&": [1, 1],
    juxtapose: [2, 2], char: [1, 1], string: [1, Infinity], tuple: [2, Infinity], "tuple-p-,": [1, Infinity],
    "block-p": [1, Infinity], "toplevel-;": [2, Infinity], if: [2, Infinity], elseif: [2, 3], while: [2, 2],
    for: [2, 2], outer: [1, 1], let: [2, 2], function: [2, 2], "function-=": [2, 2], return: [0, 1],
    break: [0, 0], continue: [0, 0], local: [1, Infinity], global: [1, Infinity], doc: [2, 2],
    macrocall: [1, Infinity], "macrocall-p": [1, Infinity], macro_name: [1, 1], "::-pre": [1, 1],
  }),
);

export type Draw = (top: number) => number;
const never: Draw = () => 0;

/** A binary operator's precedence; a comparison's is the comparisons' level. */
const binPrec = (op: string) => (COMPARISON.has(op) ? P_COMPARE : prec(op));

// Python's string tests, on code points: `s[:1]`, `s[-1:]`, `x in "…"` (true for ""), `isalpha`.
const first = (s: string) => (s === "" ? "" : String.fromCodePoint(s.codePointAt(0) ?? 0));
const last = (s: string) => [...s].at(-1) ?? "";
const among = (ch: string, set: string) => set.includes(ch);
const ALPHA = /^\p{L}+$/u;
const isAlpha = (s: string) => ALPHA.test(s);

const is = (t: Tree | undefined, ...heads: string[]): t is Node => t instanceof Node && heads.includes(t.head);

function shape(t: Node): void {
  const [low, high] = ARITY.get(t.head) ?? [0, Infinity];
  if (t.children.length < low || t.children.length > high) throw new PrintError(`\`${t.head}\` with ${t.children.length} children: ${oneLine(t)}`);
}

/** The operator `t`, one that its place takes. */
function operator(t: Tree, allowed: Set<string>): string {
  if (!(t instanceof Leaf && t.kind === "Identifier" && allowed.has(t.text))) throw new PrintError(`no operator for this place: ${oneLine(t)}`);
  return t.text;
}

/** A `Float64` as Julia shows it. */
function juliaFloat(x: number): string {
  // An infinity (`1.0e400`) is no literal: its `Infinity` is never the leaf's text.
  if (x === 0 || (Math.abs(x) >= 1e-4 && Math.abs(x) < 1e6) || !Number.isFinite(x)) {
    const s = Object.is(x, -0) ? "-0" : String(x);
    return s.includes(".") ? s : s + ".0";
  }
  const [mantissa = "", exponent = ""] = x.toExponential().split("e");
  return `${mantissa.includes(".") ? mantissa : mantissa + ".0"}e${Number(exponent)}`;
}

/** Whether `text` is a name that Julia reads as itself: it rewrites some characters (`µ` to `μ`), and refuses some. */
function isName(text: string): boolean {
  return (
    /^[\p{XID_Start}_]/u.test(text) &&
    [...text].every((ch) => "!′″‴".includes(ch) || /^\p{XID_Continue}$/u.test(ch)) &&
    !KEYWORDS.has(text) &&
    text.normalize("NFC") === text &&
    !/[\u00b5\u025b\u00b7\u0387\u210f\u2212\u1885\u1886\u200c\u200d\u30fb\uff65]/u.test(text)
  );
}

/** A leaf's source: a name, an operator's name or a literal. A character and a string's text are written only by their nodes (`quoted`). */
function leafSource(t: Leaf): string {
  let ok: boolean;
  if (t.kind === "Identifier") ok = OPERATORS.has(t.text) || isName(t.text);
  else if (t.kind === "Float") ok = /^-?[0-9]+\.[0-9]+(e-?[0-9]+)?$/.test(t.text) && t.text === juliaFloat(Number(t.text));
  else ok = LITERALS.get(t.kind)?.test(t.text) ?? false;
  if (!ok) throw new PrintError(`no source reads back as the leaf ${leafText(t)}`);
  return t.text;
}

/** A character or a string's text, in its quotes, as Julia shows it. */
function quoted(t: Tree, kind: "Char" | "String"): string {
  const printable = (s: string) => !/[\p{C}\p{Z}]/u.test(s.replaceAll(" ", ""));
  if (!(t instanceof Leaf && t.kind === kind && printable(t.text) && QUOTED[kind].test(t.text))) {
    throw new PrintError(`expected a ${kind} as Julia shows it, got ${oneLine(t)}`);
  }
  return t.text;
}

/** A name, no operator and no literal: a macro's, or its module's. */
function named(t: Tree): string {
  if (!(t instanceof Leaf && t.kind === "Identifier" && isName(t.text))) throw new PrintError(`a macro's name is a name: ${oneLine(t)}`);
  return t.text;
}

/** A macro call's name, `@m` or `Base.@m`. */
function macro(t: Tree, draw: Draw): string {
  if (is(t, "macro_name")) {
    shape(t);
    return "@" + named(t.children[0] as Tree);
  }
  if (is(t, ".") && t.children.length === 2 && is(t.children[1], "macro_name")) {
    return named(t.children[0] as Tree) + "." + macro(t.children[1] as Tree, draw);
  }
  throw new PrintError(`a macro call starts with the macro's name: ${oneLine(t)}`);
}

/** Whether `t = x` defines a method, which Julia reads as `function-=`. */
const defines = (t: Tree): boolean => is(t, "call", "call-i", "call-pre") || (is(t, "::-i") && t.children.slice(0, 1).some(defines));

/** The precedence of the form `t` prints as: the level an operand below it must reach unbracketed. */
function precOf(t: Tree): number {
  if (t instanceof Leaf) {
    if (t.kind === "Identifier") return OPERATORS.has(t.text) ? P_PAIR : P_ATOM;
    // A negative number is a literal, but `-1 ^ 2` is `-(1 ^ 2)`: it binds like a unary minus.
    return t.text.startsWith("-") ? P_UNARY : P_ATOM;
  }
  shape(t);
  const h = t.head;
  const at = (i: number) => t.children[i] as Tree;
  // A bare tuple on either side can't be bracketed with the assignment.
  if (h === "=") return is(at(0), "tuple") || !precOf(at(1)) ? 0 : P_ASSIGN;
  // A keyword takes all that follows it: `return a + b` returns the sum.
  if (["op=", "function-=", "return", "break", "continue", "local", "global", "macrocall"].includes(h)) return P_ASSIGN;
  // No operator takes a splat as its operand but in brackets.
  if (h === "...") return P_PAIR;
  if (h === "?") return P_COND;
  if (h === "||") return P_OR;
  if (h === "&&") return P_AND;
  if (h === "comparison" || h === "<:" || h === ">:") return P_COMPARE;
  if (h === "call-i") return binPrec(operator(at(1), INFIX));
  // `4y ^ 2` is `4 * (y ^ 2)`: juxtaposition binds like a prefix operator, looser than `^`.
  if (["call-pre", "<:-pre", ">:-pre", "juxtapose", "&"].includes(h)) return P_UNARY;
  if (h === "::-i" || h === "::-pre") return P_DECL;
  if (h === "tuple") return 0;
  return P_ATOM;
}

/**
 * Source that JuliaSyntax parses to `tree`. `draw(n)` (0 to n) chooses the layout where it doesn't show
 * in the tree: spaces around operators, and parentheses that aren't needed.
 */
export function source(tree: Tree, draw: Draw = never): string {
  if (!is(tree, "toplevel")) return line(tree, draw);
  // A string on the line before a statement documents it (`doc`): a blank line keeps them apart.
  let out = "";
  tree.children.forEach((x, i) => {
    const ends = is(x, "toplevel-;") ? x.children.slice(-1) : [x];
    const documents = i + 1 < tree.children.length && ends.some((y) => is(y, "string"));
    out += line(x, draw) + (documents ? "\n\n" : "\n");
  });
  return out || "\n";
}

/** One line of the top level: a statement, or several after `;`. */
function line(t: Tree, draw: Draw): string {
  if (!is(t, "toplevel-;")) return documented(t, draw, 0);
  shape(t);
  return t.children.map((x) => documented(x, draw, 0)).join("; ");
}

/** A statement of the top level or of a `begin`, where alone a string documents what's on the next line (#2076). */
function documented(t: Tree, draw: Draw, indent: number): string {
  if (!is(t, "doc")) return stmt(t, draw, indent);
  shape(t);
  const [text, what] = t.children as [Tree, Tree];
  if (!is(text, "string")) throw new PrintError(`a docstring is a string: ${oneLine(t)}`);
  return src(text, draw) + "\n" + "    ".repeat(indent) + stmt(what, draw, indent);
}

/** `t` as an operand where the context needs precedence `need` (more than `need` if `strict`). */
function wrap(t: Tree, need: number, draw: Draw, strict = false): string {
  const s = src(t, draw);
  const p = precOf(t);
  if (p < need || (strict && p === need)) {
    if (p === 0) throw new PrintError("a bare tuple can't be bracketed without becoming `tuple-p`");
    return "(" + s + ")";
  }
  // Now and then a bracket that isn't needed: it doesn't show in the tree.
  if (p !== 0 && draw(7) === 7) return "(" + s + ")";
  return s;
}

/** As `wrap`, but with no bracket that isn't needed, so that nothing more is drawn. */
function needs(t: Tree, need: number, draw: Draw): string {
  const s = src(t, draw);
  const p = precOf(t);
  if (p >= need) return s;
  if (p === 0) throw new PrintError(`a bare tuple can't stand here: ${s}`);
  return "(" + s + ")";
}

/** `s`, the source of `t`, before a `[` or a `{`: Julia takes neither after an `end`. */
const postfixed = (s: string, t: Tree) => (t instanceof Node && COMPOUND.has(t.head) && first(s) !== "(" ? "(" + s + ")" : s);

/** Whether what follows `t` after a `,` would join it: a `return`, or an assignment of one. */
const takesCommas = (t: Tree): boolean =>
  is(t, "return", "local", "global", "macrocall") || (is(t, "=", "op=", "function-=") && takesCommas(t.children.at(-1) as Tree));

/** One of a list whose commas are its own: of a `[…]`, a `{…}` or a `let`. */
function element(t: Tree, draw: Draw): string {
  const s = needs(t, P_ASSIGN, draw);
  return takesCommas(t) ? "(" + s + ")" : s;
}

/**
 * Spaces around an operator, or none. A word operator (`in`, `isa`) always has them, and so does `:`,
 * which needs them inside a `?`'s branches.
 */
const infix = (op: string, draw: Draw) => (isAlpha(op) || op === ":" || draw(1) === 0 ? ` ${op} ` : op);

const OPCHARS = "+-*/\\^%&|<>=!~:÷.";

/**
 * Operands with an infix operator between each two: spaced, or (drawn) not, unless an operand then
 * starts or ends with an operator's character, which would lex as one longer operator (`a--b`, `a<|(b)`).
 */
function joinInfix(ops: string[], parts: string[], draw: Draw): string {
  let out = parts[0] ?? "";
  ops.forEach((op, i) => {
    const x = parts[i + 1] ?? "";
    const tight = infix(op, draw) === op && !(among(first(x), OPCHARS) || among(last(out), OPCHARS));
    out += (tight ? op : ` ${op} `) + x;
  });
  return out;
}

const join = (parts: string[], sep = ", ") => parts.join(sep);

/**
 * A block's statements, indented, each on a line of its own or (drawn) after a `;`: a block's tree
 * doesn't show which, unlike the top level's.
 */
function blockLines(t: Tree, draw: Draw, indent: number, statement: (t: Tree, draw: Draw, indent: number) => string = stmt): string {
  if (!(t instanceof Node) || t.head !== "block") throw new PrintError("expected a block");
  const pad = "    ".repeat(indent);
  let out = "";
  t.children.forEach((c, i) => {
    if (i === 0) out += pad;
    else if (draw(1)) out += "; ";
    // In a `begin` too, a string on the line before a statement documents it.
    else out += (is(t.children[i - 1], "string") ? "\n\n" : "\n") + pad;
    out += statement(c, draw, indent);
  });
  return out ? out + "\n" : "";
}

/** What an `if`, `elseif` or `while` tests: an assignment or a pair there is bracketed, or Julia refuses it. */
const condition = (t: Tree, draw: Draw) => wrap(t, P_PAIR + 1, draw);

/** One of a `for`'s specs, `x in xs`: written with `in`, `=` or `∈`, which the tree doesn't show. */
function iteration(t: Tree, draw: Draw): string {
  if (!(t instanceof Node) || t.head !== "in" || t.children.length !== 2) throw new PrintError("a `for` iterates over `in`s");
  const [v, over] = t.children as [Tree, Tree];
  let name: string;
  if (is(v, "outer")) {
    shape(v);
    name = "outer " + needs(v.children[0] as Tree, prec("|>"), draw);
    if (/^outer (::|(in|isa|where)(?![\p{L}\p{N}_]))/u.test(name)) throw new PrintError(`\`for ${name}\` reads as another iteration`);
  } else name = needs(v, prec("|>"), draw);
  // Python's `(" in ", " = ", " ∈ ")[draw(2)]`: a negative draw (a replayed choice) counts from the end,
  // and past either end it raises.
  const k = draw(2);
  const word = [" in ", " = ", " ∈ "][k < 0 ? k + 3 : k];
  if (word === undefined) throw new Error("IndexError: tuple index out of range");
  return name + word + wrap(over, prec("|>"), draw);
}

const COMPOUND = new Set(["if", "while", "for", "function", "let", "block"]);

/** Operators that are words: a macro's argument that is one is bracketed. */
const WORDS = new Set(["in", "isa", "where"]);

/**
 * A statement (a block's child): an expression, a form that ends with `end`, or a macro call, whose
 * last argument may end with `end` (#2077).
 */
function stmt(t: Tree, draw: Draw, indent: number): string {
  if (t instanceof Node && COMPOUND.has(t.head)) return compound(t, draw, indent);
  if (is(t, "macrocall")) {
    // A macro call with its arguments after spaces (#2077): a definition's long form ends with `end`.
    shape(t);
    let out = macro(t.children[0] as Tree, draw);
    for (const x of t.children.slice(1)) {
      let a = stmt(x, draw, indent);
      // Spaces part the arguments, and change how an expression reads: only a name, a literal, or a
      // definition or a bare tuple that is the one argument, stands without brackets.
      const plain = x instanceof Leaf && !OPERATORS.has(x.text) && !WORDS.has(x.text);
      const alone = t.children.length === 2 && (is(x, "=", "function", "function-=") || precOf(x) === 0);
      if (!(plain || alone)) {
        if (precOf(x) === 0) throw new PrintError(`a bare tuple is a macro's only argument, or none: ${oneLine(t)}`);
        a = "(" + a + ")";
      }
      out += " " + a;
    }
    return out;
  }
  return src(t, draw, indent);
}

function compound(t: Node, draw: Draw, indent: number): string {
  const pad = "    ".repeat(indent);
  shape(t);
  const h = t.head;
  const c = t.children;
  const at = (i: number) => c[i] as Tree;
  if (h === "block") return "begin\n" + blockLines(t, draw, indent + 1, documented) + pad + "end";
  if (h === "while") {
    const cond = condition(at(0), draw);
    return "while " + cond + "\n" + blockLines(at(1), draw, indent + 1) + pad + "end";
  }
  if (h === "for") {
    const it = at(0);
    if (!(it instanceof Node) || it.head !== "iteration" || it.children.length === 0) throw new PrintError("a `for` needs its iterations");
    const specs = join(it.children.map((x) => iteration(x, draw)));
    return "for " + specs + "\n" + blockLines(at(1), draw, indent + 1) + pad + "end";
  }
  if (h === "if") {
    const cond = condition(at(0), draw);
    let out = "if " + cond + "\n" + blockLines(at(1), draw, indent + 1);
    let rest = c.slice(2);
    while (rest.length) {
      if (rest.length > 1) throw new PrintError("one `elseif` or `else` follows a branch");
      const r = rest[0] as Tree;
      if (r instanceof Node && r.head === "elseif") {
        shape(r);
        const cnd = condition(r.children[0] as Tree, draw);
        out += pad + "elseif " + cnd + "\n" + blockLines(r.children[1] as Tree, draw, indent + 1);
        rest = r.children.slice(2);
      } else {
        out += pad + "else\n" + blockLines(r, draw, indent + 1);
        rest = [];
      }
    }
    return out + pad + "end";
  }
  if (h === "function") {
    // A name alone there is `(function f)`, with no block.
    let inside = at(0);
    while (is(inside, "::-i") && inside.children.length) inside = inside.children[0] as Tree;
    // `function -a` is an error, and `function -(a)` a call.
    if (!(is(inside, "call") || is(at(0), "tuple-p", "tuple-p-,"))) throw new PrintError("a `function`'s signature is a call or a tuple");
    const sig = src(at(0), draw);
    return "function " + sig + "\n" + blockLines(at(1), draw, indent + 1) + pad + "end";
  }
  if (h === "let") {
    const binds = at(0);
    if (!is(binds, "block")) throw new PrintError("a `let`'s bindings are a block");
    const bs = join(binds.children.map((b) => element(b, draw)));
    return "let " + bs + "\n" + blockLines(at(1), draw, indent + 1) + pad + "end";
  }
  throw new PrintError(`no compound form for ${h}`);
}

const JOINS = /^[eEfF](?:[-+\p{Nd}]|(?=\n?$))/u;
const BEGIN = /(?<![\p{L}\p{N}_])begin(?![\p{L}\p{N}_])/u;

function src(t: Tree, draw: Draw, indent = 0): string {
  if (t instanceof Leaf) return leafSource(t);
  shape(t);
  const h = t.head;
  const c = t.children;
  const at = (i: number) => c[i] as Tree;
  if (COMPOUND.has(h) || h === "macrocall") return stmt(t, draw, indent);
  // `@m(a, b)`: the arguments in brackets, right after the name.
  if (h === "macrocall-p") return macro(at(0), draw) + "(" + join(c.slice(1).map((x) => element(x, draw))) + ")";
  if (h === "call-i") {
    const a = at(0);
    const op = operator(at(1), INFIX);
    const p = binPrec(op);
    const right = RIGHT.has(op);
    // A comparison's operand can't be another comparison: `a == b == c` would chain.
    const chains = COMPARISON.has(op);
    if (NARY.has(op)) {
      if (op === ":" && c.length > 4) throw new PrintError("`a:b:c:d` reads as `(a:b:c):d`");
      // The first operand can't be the same chain, or it would join it.
      const inner = is(a, "call-i") ? a.children[1] : undefined;
      const same = inner instanceof Leaf && inner.text === op && inner.kind === "Identifier";
      const head = same ? "(" + src(a, draw) + ")" : wrap(a, p, draw, false);
      const rest = c.slice(2).map((x) => wrap(x, p, draw, true));
      return joinInfix(rest.map(() => op), [head, ...rest], draw);
    }
    if (c.length !== 3) throw new PrintError(`a binary call with ${c.length - 1} operands`);
    // A `?` before `=>` would take the pair into its last branch.
    const left = wrap(a, op === "=>" ? P_COND + 1 : p, draw, right || chains);
    const rightS = wrap(at(2), p, draw, !right || chains);
    return joinInfix([op], [left, rightS], draw);
  }
  if (h === "<:" || h === ">:") {
    const parts = c.map((x) => wrap(x, P_COMPARE, draw, true));
    return joinInfix([h], parts, draw);
  }
  if (h === "call-pre" || h === "<:-pre" || h === ">:-pre") {
    const op = h === "call-pre" ? operator(at(0), CALL_PRE) : h.slice(0, 2);
    const x = h === "call-pre" ? at(1) : at(0);
    let inner = wrap(x, P_UNARY, draw);
    // `-(a, b)`, `-()` and `-(a...)` are calls, and `- (a, b)` an error.
    if (is(x, "tuple-p", "tuple-p-,", "...")) throw new PrintError(`a prefix operator before this has no source: ${src(x, never)}`);
    // An operand that starts with an operator could join it (`--x`, and `-%(x)` since 1.14).
    if ((x instanceof Leaf && (x.kind === "Integer" || x.kind === "Float")) || !(isAlpha(first(inner)) || among(first(inner), "_(\"'[:"))) {
      inner = "(" + src(x, draw) + ")";
    } else if (first(inner) === "(" && !oneBracket(inner)) {
      // `!(2,) ^ y` would call `!` on `(2,)`: the whole operand in brackets of its own.
      inner = "(" + inner + ")";
    }
    return op + inner;
  }
  if (h === "comparison") {
    if (c.length % 2 === 0) throw new PrintError("a comparison ends in an operand");
    const parts = c.filter((_, i) => i % 2 === 0).map((x) => wrap(x, P_COMPARE, draw, true));
    return joinInfix(
      c.filter((_, i) => i % 2 === 1).map((op) => operator(op, COMPARISON)),
      parts,
      draw,
    );
  }
  if (h === "||" || h === "&&") {
    const p = h === "||" ? P_OR : P_AND;
    const left = wrap(at(0), p, draw, true);
    return left + ` ${h} ` + wrap(at(1), p, draw);
  }
  if (h === "?") {
    const a = condPart(at(0), draw, true);
    const b = condPart(at(1), draw, true);
    return a + " ? " + b + " : " + condPart(at(2), draw, false);
  }
  if (h === "=") {
    const lhs = at(0);
    if (defines(lhs)) throw new PrintError("`f() = x` reads as `function-=`");
    // A bare tuple on either side stays bare: in brackets it would be a `tuple-p`.
    let left: string;
    if (is(lhs, "tuple")) {
      shape(lhs);
      left = join(lhs.children.map((x) => wrap(x, P_COND + 1, draw)));
    } else left = needs(lhs, P_COND + 1, draw);
    return left + " = " + (precOf(at(1)) === 0 ? src(at(1), draw) : wrap(at(1), P_ASSIGN, draw));
  }
  if (h === "op=") {
    const lhs = needs(at(0), P_COND + 1, draw);
    return lhs + ` ${operator(at(1), UPDATE)}= ` + wrap(at(2), P_ASSIGN, draw);
  }
  if (h === "call") {
    const f = at(0);
    if (f instanceof Leaf && f.kind !== "Identifier") throw new PrintError("`1(x)` is a juxtaposition");
    const fs = f instanceof Leaf ? src(f, draw) : "(" + src(f, draw) + ")";
    if (precOf(f) === 0) throw new PrintError("a bare tuple can't be called");
    const args = c.slice(1);
    let params: Node | null = null;
    const tail = args.at(-1);
    if (tail instanceof Node && tail.head === "parameters") {
      params = tail;
      args.pop();
    }
    if (f instanceof Leaf && PREFIX.has(f.text) && args.length === 1 && !is(args[0], "...")) {
      throw new PrintError(`\`${f.text}\` before one argument is a prefix call`);
    }
    let s = fs + "(" + join(args.map((a) => arg(a, draw)));
    if (params !== null) s += "; " + join(params.children.map((a) => arg(a, draw)));
    return s + ")";
  }
  if (h === "tuple-p" || h === "tuple-p-,") {
    if (h === "tuple-p" && c.length === 1) throw new PrintError("`(a)` is only `a`, and `(a,)` a `tuple-p-,`");
    const inner = join(c.map((x) => arg(x, draw)));
    return "(" + inner + (h === "tuple-p-," ? "," : "") + ")";
  }
  if (h === "tuple") return join(c.map((x) => wrap(x, P_ASSIGN + 1, draw)));
  if (h === "juxtapose") {
    const [a, b] = c as [Tree, Tree];
    let left = src(a, draw);
    const right = wrap(b, P_ATOM, draw);
    if (a instanceof Node) {
      // After a bracket, Julia juxtaposes by what is in it: not after `(a::T)`, `(&a)` or `(break)`.
      if (!is(a, "call", "call-i", "call-pre", "ref", "curly", "juxtapose")) throw new PrintError("this can't be juxtaposed");
      left = "(" + left + ")";
    } else if (a.kind !== "Integer" && a.kind !== "Float" && a.kind !== "Float32") {
      // `a(b)` is a call, and `truex` one name.
      throw new PrintError("only a number or what's in brackets is juxtaposed");
    }
    // Only a name, or what starts with one or a bracket, can follow a number: `35` is one number, and so
    // are `0x…`, `3e-1` and `3f0`. `2in` is an error.
    const named =
      isAlpha(first(right)) &&
      !((b instanceof Leaf && b.kind !== "Identifier") || (b instanceof Node && COMPOUND.has(b.head)) || /^(in|isa|where|true|false)(?![\p{L}\p{N}_])/u.test(right));
    const joins = (left === "0" && among(first(right), "xXobOB")) || JOINS.test(right);
    if (a instanceof Node && !(named && !joins)) throw new PrintError("`(a)(b)` is a call");
    return left + (first(right) === "(" || (named && !joins) ? right : "(" + right + ")");
  }
  if (h === "::-i") {
    const left = wrap(at(0), P_DECL, draw, true);
    return left + "::" + wrap(at(1), P_DECL, draw, true);
  }
  // An unnamed parameter, `::T` (#2078).
  if (h === "::-pre") return "::" + wrap(at(0), P_DECL, draw, true);
  if (h === "curly") {
    const base = postfixed(needs(at(0), P_ATOM, draw), at(0));
    return base + "{" + join(c.slice(1).map((x) => element(x, draw))) + "}";
  }
  if (h === "ref") {
    const base = postfixed(wrap(at(0), P_ATOM, draw), at(0));
    return base + "[" + join(c.slice(1).map((x) => index(x, draw))) + "]";
  }
  if (h === "return") return h + (c.length === 0 ? "" : " " + src(at(0), draw));
  if (h === "local" || h === "global") {
    // `local a = 1, b` gives `a` the tuple `1, b`.
    if (c.length > 1) return h + " " + join(c.map((x) => needs(x, P_ASSIGN + 1, draw)));
    if (is(at(0), "tuple")) throw new PrintError(`\`${h} a, b\` names two, not a tuple`);
    return h + " " + src(at(0), draw);
  }
  if (h === "break" || h === "continue") return h;
  if (h === "function-=") {
    if (!defines(at(0))) throw new PrintError("`function-=` defines a call, or it reads as `=`");
    const sig = src(at(0), draw);
    return sig + " = " + wrap(at(1), P_ASSIGN, draw);
  }
  if (h === "...") return wrap(at(0), P_SPLAT + 1, draw) + "...";
  if (h === "&") {
    const s = needs(at(0), P_ASSIGN, draw);
    return "&" + (at(0) instanceof Leaf && precOf(at(0)) === P_ATOM ? s : "(" + s + ")");
  }
  if (h === "block-p") {
    // `(a; b)`, and `(a;)` for one statement, since `(a)` is only `a`.
    const parts = c.map((x) => stmt(x, draw, indent));
    // `(a...; b)` is a tuple.
    if (!c.every((x) => precOf(x) !== 0) || is(c[0], "...")) throw new PrintError("no source in brackets gives this block");
    return "(" + join(parts, "; ") + (c.length === 1 || draw(7) === 7 ? ";" : "") + ")";
  }
  if (h === "string") return '"' + stringBody(c, draw) + '"';
  if (h === "char") return quoted(at(0), "Char");
  if (h === "vect") return "[" + join(c.map((x) => element(x, draw))) + "]";
  throw new PrintError(`no printing for \`${h}\``);
}

/** What a string's quotes hold: its text, and `$x` or `$(…)` for each interpolation. */
function stringBody(c: readonly Tree[], draw: Draw): string {
  const text = c.map((x) => x instanceof Leaf && x.kind === "String");
  let out = "";
  c.forEach((x, i) => {
    if (text[i]) {
      const body = quoted(x, "String").slice(1, -1);
      if (c.length > 1 && (!body || (i > 0 && text[i - 1]))) throw new PrintError("a string's text is one whole between interpolations");
      out += body;
      return;
    }
    // The next text's first character, which `$x` would take into the name if it could.
    const after = text[i + 1] ? ([...(c[i + 1] as Leaf).text][1] ?? "") : "";
    const joins = after !== "" && (after.charCodeAt(0) > 0x7f || /^[\p{L}\p{N}_!]$/u.test(after));
    if (x instanceof Leaf && x.kind === "Identifier" && isName(x.text) && !joins) out += "$" + x.text;
    else out += "$(" + wrap(x, P_ASSIGN, draw) + ")";
  });
  return out;
}

/** Each character of the source `s` that isn't in a string or a character, with its place and the number of brackets that hold it. */
function* outside(chars: string[]): Generator<[number, string, number]> {
  const held: string[] = []; // the brackets and quotes open
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i] as string;
    const top = held.at(-1);
    if (top === '"' || top === "'") {
      if (ch === "\\") i++;
      else if (ch === top) held.pop();
      else if (top === '"' && ch === "$" && chars[i + 1] === "(") {
        held.push("(");
        i++;
      }
    } else {
      if (")]}".includes(ch)) held.pop();
      yield [i, ch, held.length];
      if ("([{\"'".includes(ch)) held.push(ch);
    }
  }
}

/** Whether `s`, which starts with `(`, is one bracketed whole, `(…)`: its first `(` closes at its end. */
function oneBracket(s: string): boolean {
  const chars = [...s];
  for (const [i, ch, depth] of outside(chars)) if (ch === ")" && depth === 0) return i === chars.length - 1;
  return false;
}

/** A `?`'s part: a range in it is bracketed, or its `:` would read as the `?`'s own. */
function condPart(t: Tree, draw: Draw, strict: boolean): string {
  const s = wrap(t, P_COND, draw, strict);
  return openColon(s) ? "(" + s + ")" : s;
}

/** Whether `s` has a ` : ` outside brackets, strings and characters. */
function openColon(s: string): boolean {
  const chars = [...s];
  for (const [i, ch, depth] of outside(chars)) if (ch === ":" && depth === 0 && chars[i - 1] === " " && chars[i + 1] === " ") return true;
  return false;
}

/** An index. `begin` there is the first index, in brackets too, so no source gives a block in one. */
function index(t: Tree, draw: Draw): string {
  const s = element(t, draw);
  if (BEGIN.test(s)) throw new PrintError(`a block in an index has no source: ${s}`);
  return s;
}

/**
 * An argument in a call or a tuple. `=` there gives a keyword's value, or a parameter's default
 * (`a::Int = 1`), and does so in brackets of its own too: an assignment as an argument is a `block`.
 */
function arg(t: Tree, draw: Draw): string {
  if (is(t, "=") && t.children.length === 2) {
    const lhs = t.children[0] as Tree;
    if (!defines(lhs) && (lhs instanceof Leaf || lhs.head === "::-i")) {
      const l = src(lhs, draw);
      const s = l + " = " + wrap(t.children[1] as Tree, P_ASSIGN + 1, draw);
      return draw(7) === 7 ? "(" + s + ")" : s;
    }
  }
  return wrap(t, P_ASSIGN + 1, draw);
}

// ---- Templates (#749; ported from `jtree.py` for difftest's generators, #1989)
//
// A template is a tree in S-expression text, with holes: `(call-i ?a + ?b)`. It is read once, and
// filled as often as a generator draws. `?a` stands for one tree and `?a...` for any number of
// children; `?a:Int` has a sort, which says what may fill it. What a sort means is the generator's: a
// name of its grammar (`expr`, `test`), or a type that it tracks (`Int`, `Bool`).
//
//     template("(call-i ?a + ?b)").fill(null, { a: "x", b: "1" })   // (call-i x + 1)
//     template("(? ?c:Bool ?a:Int ?b:Int)").fill(make)              // each hole from make(sort), left to right

const NUMBER: [string, RegExp][] = [
  ["Integer", /^-?\d+$/],
  ["Float", /^-?\d+\.\d+(e-?\d+)?$/],
];
const KINDS = new Set(["Identifier", "Integer", "BinInt", "OctInt", "HexInt", "Float", "Float32", "Bool", "String", "Char"]);
const TOKEN = /\s*(\(|\)|"(?:[^"\\]|\\.)*"(?:::\w+)?|[^\s()"][^\s()]*)/y;
const HOLE = /^\?([a-z_]\w*)(?::(\w+))?(\.\.\.)?$/;
// Python's `str.isdigit` on a first character: decimal digits, and the superscripts and subscripts.
const DIGIT = /^[\p{Nd}\u00b2\u00b3\u00b9\u2070\u2074-\u2079\u2080-\u2089]/u;

/** A template that can't be read, or a hole that isn't filled as it asks. */
export class TemplateError extends Error {}

/** A hole of a template: its name, its sort (or none), and whether it takes any number of children. */
export class Hole {
  constructor(
    readonly name: string,
    readonly sort: string | null = null,
    readonly many = false,
  ) {}
}

type Pattern = Tree | Hole | PatternNode;
class PatternNode {
  constructor(
    readonly head: string,
    readonly children: readonly Pattern[],
  ) {}
}

/**
 * The leaf `text` stands for, its kind from its spelling: `3`, `-2.5` and `5.0e-5` as Julia shows them,
 * `true`, a string in its quotes, and otherwise a name or an operator. Any other kind is written out
 * (`'a'::Char`).
 */
export function atom(text: string): Leaf {
  const m = KIND.exec(text);
  if (m) {
    if (!m[1] || !KINDS.has(m[2] as string)) throw new TemplateError(`\`${m[2]}\` isn't a leaf's kind: a declaration is \`(::-i ${m[1]} ${m[2]})\``);
    return new Leaf(m[1], m[2]);
  }
  for (const [kind, form] of NUMBER) if (form.test(text)) return new Leaf(text, kind);
  if (DIGIT.test(text)) throw new TemplateError(`what kind of number is \`${text}\`? Write it as \`${text}::Kind\``);
  return new Leaf(text, text === "true" || text === "false" ? "Bool" : text.startsWith('"') ? "String" : "Identifier");
}

/** The tree `text` writes, a `Hole` where it has one. */
function readTemplate(source: string): Pattern {
  const text = source.trimEnd();
  const tokens: string[] = [];
  let at = 0;
  while (at < text.length) {
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(text);
    if (!m) throw new TemplateError(`can't read a template's \`${text.slice(at)}\``);
    tokens.push(m[1] as string);
    at = TOKEN.lastIndex;
  }
  const item = (i: number): [Pattern, number] => {
    const tok = tokens[i];
    if (tok === undefined || tok === ")") throw new TemplateError(`a tree is missing in \`${text}\``);
    if (tok !== "(") {
      const hole = HOLE.exec(tok);
      if (hole) return [new Hole(hole[1] as string, hole[2] ?? null, hole[3] !== undefined), i + 1];
      if (tok.startsWith("?") && tok.length > 1) throw new TemplateError(`\`${tok}\` isn't a hole: \`?name\`, \`?name:sort\`, each with \`...\` or not`);
      return [atom(tok), i + 1];
    }
    const head = tokens[i + 1];
    if (head === undefined || "()".includes(head)) throw new TemplateError(`a node without its head in \`${text}\``);
    const children: Pattern[] = [];
    let j = i + 2;
    while (j < tokens.length && tokens[j] !== ")") {
      const [child, next] = item(j);
      children.push(child);
      j = next;
    }
    if (j >= tokens.length) throw new TemplateError(`\`(${head}\` isn't closed in \`${text}\``);
    return [new PatternNode(head, children), j + 1];
  };
  const [tree, end] = item(0);
  if (end !== tokens.length) throw new TemplateError(`one tree to a template, and more follows it in \`${text}\``);
  if (tree instanceof Hole && tree.many) throw new TemplateError(`\`${text}\` has no node to hold its children`);
  return tree;
}

const holesOf = (tree: Pattern): Hole[] => (tree instanceof Hole ? [tree] : tree instanceof PatternNode ? tree.children.flatMap(holesOf) : []);

/** What fills a hole: a tree, or a string, which is an atom; a list of them for `?a...`. */
export type Filler = Tree | string | readonly (Tree | string)[];

/** A tree with holes. `holes` lists them from left to right. */
export class Template {
  readonly tree: Pattern;
  readonly holes: readonly Hole[];
  readonly names: ReadonlySet<string>;

  constructor(readonly text: string) {
    this.tree = readTemplate(text);
    this.holes = holesOf(this.tree);
    const sorts = new Map<string, Hole>();
    for (const h of this.holes) {
      const seen = sorts.get(h.name);
      if (seen === undefined) sorts.set(h.name, h);
      else if (seen.sort !== h.sort || seen.many !== h.many) throw new TemplateError(`\`?${h.name}\` is two different holes in \`${text}\``);
    }
    this.names = new Set(sorts.keys());
  }

  /**
   * The tree with each hole filled, from left to right: from `given` by its name, and otherwise by
   * `make(sort)`. A string given is an atom. A hole named twice is made once, and is the same tree in both
   * places. Every hole must be filled, and everything given must have its hole.
   */
  fill(make: ((sort: string) => Filler) | null = null, given: Record<string, Filler> = {}): Tree {
    const extra = Object.keys(given).filter((k) => !this.names.has(k)).sort();
    if (extra.length) throw new TemplateError(`\`${this.text}\` has no hole \`?${extra[0]}\``);
    const values = new Map<string, Tree[]>();
    for (const h of this.holes) {
      if (values.has(h.name)) continue;
      let value: Filler;
      if (Object.hasOwn(given, h.name)) value = given[h.name] as Filler;
      else if (make !== null && h.sort !== null) value = make(h.sort);
      else throw new TemplateError(`nothing fills \`?${h.name}\` in \`${this.text}\``);
      values.set(h.name, this.checked(h, value));
    }
    return filled(this.tree, values);
  }

  private checked(hole: Hole, value: Filler): Tree[] {
    if (hole.many && !Array.isArray(value)) throw new TemplateError(`\`?${hole.name}...\` in \`${this.text}\` takes a list of trees`);
    const items = (hole.many ? value : [value]) as readonly unknown[];
    return items.map((v) => {
      const t = typeof v === "string" ? atom(v) : v;
      if (!(t instanceof Leaf || t instanceof Node)) throw new TemplateError(`\`?${hole.name}\` in \`${this.text}\` takes a tree`);
      return t;
    });
  }
}

function filled(tree: Pattern, values: Map<string, Tree[]>): Tree {
  if (tree instanceof Hole) return (values.get(tree.name) as Tree[])[0] as Tree;
  if (!(tree instanceof PatternNode)) return tree;
  const children: Tree[] = [];
  for (const c of tree.children) {
    if (c instanceof Hole) children.push(...(values.get(c.name) as Tree[]));
    else children.push(filled(c, values));
  }
  return new Node(tree.head, children);
}

const TEMPLATES = new Map<string, Template>();

/** The template `text` writes, read the first time and kept. */
export function template(text: string): Template {
  let t = TEMPLATES.get(text);
  if (t === undefined) {
    t = new Template(text);
    TEMPLATES.set(text, t);
  }
  return t;
}

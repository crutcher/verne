
// ---- terms, as `antt nf` prints them
export type T = { op: string; args: T[] };
export const atom = (op: string): T => ({ op, args: [] });
export function parse(s: string): T {
  const ts = s.replaceAll("[]", "nil").match(/[()\[\]|]|[^\s()\[\]|]+/g)!; let p = 0;
  const skip = () => { let d = 0; do { const t = ts[p++]!; if (t === "(") d++; if (t === ")") d--; } while (d > 0); };
  const name = (t: string) => t.replace(/^.*\.(?=[^.]+$)/, "");
  function one(): T {
    const t = ts[p++]!;
    if (t === "(") { const e = expr(); if (ts[p++] !== ")") throw new Error(`parse at ${ts.slice(p - 6, p + 3).join(" ")}`); return e; }
    if (t === "λ") { const xs: string[] = []; for (;;) { const x = ts[p++]!; xs.push(x.replace(/\.$/, "")); if (x.endsWith(".")) break; } return { op: `λ ${xs.join(" ")}`, args: [expr()] }; }
    if (t === "elim") {
      const of = one(); if (ts[p] === "as") { p++; skip(); }
      const cases: T[] = []; p++;  // [
      while (ts[p - 1] !== "]") { let pat = ""; while (ts[p] !== "↦") pat += name(ts[p++]!) + " "; p++; cases.push({ op: pat.trim(), args: [expr()] }); p++; }
      return { op: "elim", args: [of, ...cases] };
    }
    return atom(t === "nil" ? "[]" : /^\d+$/.test(t) ? t : name(t));
  }
  // A probe which uses division imports ◌/◌. The next result then
  // prints '/' infix, even inside an otherwise prefix expression.
  const precedence = new Map([["+", 1], ["-", 1], ["*", 2], ["/", 2], ["%", 2], ["^", 3]]);
  function expr(min = 0): T {
    let f = one(); const args: T[] = [];
    while (p < ts.length && !precedence.has(ts[p]!) && ![")", "]", "|", "∷", "↦"].includes(ts[p]!)) args.push(one());
    if (args.length) f = f.args.length ? { op: "apply", args: [f, ...args] } : { op: f.op, args };
    while ((precedence.get(ts[p]!) ?? -1) >= min) {
      const op = ts[p++]!;
      f = { op: "◌" + op + "◌", args: [f, expr(precedence.get(op)! + (op === "^" ? 0 : 1))] };
    }
    if (!min && ts[p] === "∷") { p++; f = { op: "∷", args: [f, expr()] }; }
    return f;
  }
  return expr();
}
const B64 = 1n << 64n, B63 = 1n << 63n;
export const lit = (t: T) => /^\d+$/.test(t.op) ? BigInt(t.op) : undefined;
export const shape = (t: T): string => t.args.length ? `${t.op}(${t.args.map(shape).join(",")})` : t.op;
// the same term with the names that the other files give to it. Whether it's the same, the checker says in the end
export function nice(t: T): T {
  const shorthand = word(t); if (shorthand) return shorthand;
  t = { op: t.op, args: t.args.map(nice) };
  const [a, b] = t.args;
  if (t.op === "apply" && a!.op === "elim" && /^false\(λ (\S+) (\S+)\(\2\)\)\|true\(λ (\S+) (\S+)\(\3\)\)$/.test(a!.args.slice(1).map(shape).join("|"))) return { op: "cond", args: [a!.args[0]!, ...t.args.slice(1)] };
  // a test with two plain answers, such as not
  if (t.op === "elim" && t.args.length === 3 && b!.op === "false" && t.args[2]!.op === "true" && b!.args.length === 1 && t.args[2]!.args.length === 1 && !b!.args[0]!.op.startsWith("λ")) return { op: "cond", args: [a!, t.args[2]!.args[0]!, b!.args[0]!] };
  if (t.op === "elim" && a!.op === "compare") {
    const [x, y] = a!.args as [T, T];
    const by = t.args.slice(1).map(shape).join(" ");
    if (by === "lt(true) eq(true) gt(false)") {
      if (y.op === "lifted") {
        if (x.op === "suc" && x.args[0]!.op === "lifted") return { op: "less", args: [x.args[0]!.args[1]!, y.args[1]!] };
        if (x.op === "lifted") return { op: "at_most", args: [x.args[1]!, y.args[1]!] };
        if (lit(x) !== undefined) return { op: "less", args: [atom(String((lit(x)! - 1n + B63) % B64)), y.args[1]!] };
      }
      return x.op === "suc" ? { op: "ltb", args: [x.args[0]!, y] } : { op: "leb", args: [x, y] };
    }
    if (by === "lt(false) eq(true) gt(false)") return { op: "eqb", args: [x, y] };
  }
  if (t.op === "◌%◌" && lit(b!) === B64 && a!.op === "◌+◌") {
    const [x, y] = a!.args as [T, T];
    if (lit(y) === B63) return { op: "lifted", args: [atom("64"), x] };
    if (lit(y) !== undefined && lit(y)! > B63) return { op: "sub", args: [...width, x, atom(String(B64 - lit(y)!))] };
    if (y.op === "◌-◌" && lit(y.args[0]!) === B64) return { op: "sub", args: [...width, x, y.args[1]!] };
    return { op: "add", args: [x, y] };
  }
  return t;
}
export function show(t: T, inner = false): string {
  const p = (s: string) => inner ? `(${s})` : s;
  if (lit(t) === B64) return p("2 ^ 64");
  if (!t.args.length) return t.op;
  if (/^◌\S+◌$/.test(t.op) && t.args.length === 2) return p(`${show(t.args[0]!, true)} ${t.op.slice(1, -1)} ${show(t.args[1]!, true)}`);
  if (/^(elim|λ|apply|record)/.test(t.op)) fail(`a term that the script can't write: ${shape(t).slice(0, 300)}`);
  return p(`${t.op} ${t.args.map(a => show(a, true)).join(" ")}`);
}

export function fail(why: string): never { throw Error("stops: " + why); }
// Match the checker's own normal forms, so 64 unfolded tests can be printed
// as low_zeros 64 x. Keep these operations closed in the arithmetic proofs.
export const operators = ["low_zeros", "ashr", "shl", "neg", "flipsign", "sub", "sle", "slt"];
const samples = ["low_zeros 64 arg1", "ashr 64 arg1 arg2", "shl 64 arg1 arg2", "neg 64 arg1",
  "flipsign 64 arg1 arg2", "sub 64 arg1 arg2", "sle 64 0 arg1", "slt 64 arg1 0", "slt 64 arg1 arg2"];
const isTest = (s: string) => /^(sle|slt) /.test(s);
let width: T[] = [];
let patterns: { term: T; names: string[] }[] = [];
// Keep counts readable without switching to the 64-bit signed operators.
// AnTT rechecks every abbreviation against the original moves.
export function compactCounts(ask: (s: string) => T, bits: number) {
  const names = ["low_zeros", "high_zeros"];
  const forms = items(ask(`abbrev question : (arg1 : ℕ) → List ℕ
question arg1 = [ ${names.map(op => op + " " + bits + " arg1").join(", ")} ]
`));
  if (forms.length !== names.length) fail("reading normal forms of bit counts");
  patterns = forms.map((term, n) => ({ term, names: [names[n]!, String(bits), "arg1"] }));
}

export function compact(ask: (s: string) => T) {
  width = [atom("64")];
  const forms = items(ask(`abbrev question : (arg1 arg2 : ℕ) → List ℕ
question arg1 arg2 = [ ${samples.map(s => isTest(s) ? `cond (${s}) 1 0` : s).join(", ")} ]
`));
  if (forms.length !== samples.length) fail("reading normal forms of word operations");
  patterns = forms.map((t, n) => ({ term: isTest(samples[n]!) ? t.args[0]!.args[0]! : t, names: samples[n]!.split(" ") }));
}
function matches(p: T, t: T, found: Map<string, T>): boolean {
  if (p.op === "arg1" || p.op === "arg2") {
    if (found.has(p.op)) return shape(found.get(p.op)!) === shape(t);
    found.set(p.op, t);
    return true;
  }
  return p.op === t.op && p.args.length === t.args.length && p.args.every((x, n) => matches(x, t.args[n]!, found));
}
function word(t: T): T | undefined {
  for (const {term, names} of patterns) {
    const found = new Map<string, T>();
    if (matches(term, t, found)) return { op: names[0]!, args: names.slice(1).map(x => found.has(x) ? nice(found.get(x)!) : atom(x)) };
  }
}
export function items(t: T): T[] {
  const out: T[] = [];
  while (t.op === "∷") { out.push(t.args[0]!); t = t.args[1]!; }
  if (t.op !== "[]") fail("open list: " + shape(t).slice(0, 140));
  return out;
}

// The mathematics that the families' laws are written in, with three readings: AnTT's, Julia's, and a reader's.

/** An integer's expression. `name` is a parameter; `bits` counts in the word of `a` at the type `ty`. */
export type Z =
  | { k: "name"; n: string }
  | { k: "lit"; n: number }
  | { k: "add" | "sub" | "mul"; a: Z; b: Z }
  | { k: "neg" | "abs"; a: Z }
  | { k: "if"; c: B; a: Z; b: Z }
  | { k: "bits"; f: Count; ty: Ty; a: Z }
  | { k: "rest"; a: Z }
  | { k: "bytes" };
export type Count = "ones" | "leading" | "trailing" | "swap";
/** A truth value's expression. A `Char` is its word, so `ltw` and its like compare words, natural numbers in AnTT. */
export type B =
  | { k: "bname"; n: string }
  | { k: "is"; v: boolean }
  | { k: "lt" | "le" | "eq"; a: Z; b: Z }
  | { k: "ltw" | "lew" | "eqw"; a: string; b: string }
  | { k: "not"; a: B }
  | { k: "even"; a: Z }
  | { k: "and" | "or" | "same"; a: B; b: B }
  | { k: "ifb"; c: B; a: B; b: B };
/** The family's type, `Int64`, or the type of `rem(x, 2)` for an `x` of the family's type. */
export type Ty = "T" | "int64" | typeof withInt;
export const withInt = "(cv.with_int T)";
export type V =
  | { t: "num"; ty: Ty; z: Z }
  | { t: "bool"; b: B }
  | { t: "chr"; w: string }
  | { t: "missing" }
  | { t: "type"; ty: string }
  | { t: "symbol"; n: string }
  | { t: "module"; n: string }
  | { t: "fn"; n: string }
  | { t: "pick"; c: B; a: V; b: V }
  | { t: "tuple"; vs: V[] };

export const name = (n: string): Z => ({ k: "name", n });
export const lit = (n: number): Z => ({ k: "lit", n });
export const add = (a: Z, b: Z): Z => ({ k: "add", a, b });
export const sub = (a: Z, b: Z): Z => ({ k: "sub", a, b });
export const mul = (a: Z, b: Z): Z => ({ k: "mul", a, b });
export const neg = (a: Z): Z => ({ k: "neg", a });
export const abs = (a: Z): Z => ({ k: "abs", a });
export const pick = (c: B, a: Z, b: Z): Z => ({ k: "if", c, a, b });
export const bits = (f: Count, ty: Ty, a: Z): Z => ({ k: "bits", f, ty, a });
export const rest = (a: Z): Z => ({ k: "rest", a });
export const even = (a: Z): B => ({ k: "even", a });
export const lt = (a: Z, b: Z): B => ({ k: "lt", a, b });
export const le = (a: Z, b: Z): B => ({ k: "le", a, b });
export const eq = (a: Z, b: Z): B => ({ k: "eq", a, b });
// Where AnTT computes, so do these.
export const not = (a: B): B => (a.k === "is" ? is(!a.v) : { k: "not", a });
export const and = (a: B, b: B): B => (a.k === "is" ? (a.v ? b : a) : { k: "and", a, b });
export const or = (a: B, b: B): B => (a.k === "is" ? (a.v ? a : b) : { k: "or", a, b });
/** `a` if `c`, else `b`: for two values of one kind, a value of that kind. */
export function choose(c: B, a: V, b: V): V {
  if (c.k === "is") return c.v ? a : b;
  if (a.t === "num" && b.t === "num" && a.ty === b.ty) return num(a.ty, pick(c, a.z, b.z));
  if (a.t === "bool" && b.t === "bool") return bool({ k: "ifb", c, a: a.b, b: b.b });
  return { t: "pick", c, a, b };
}
export const same = (a: B, b: B): B => ({ k: "same", a, b });
export const is = (v: boolean): B => ({ k: "is", v });
export const flag = (n: string): B => ({ k: "bname", n });
export const num = (ty: Ty, z: Z): V => ({ t: "num", ty, z });
export const bool = (b: B): V => ({ t: "bool", b });
export const tuple = (...vs: V[]): V => ({ t: "tuple", vs });

// ---- AnTT

const counts: Record<Count, string> = { ones: "cs.popcount", leading: "cs.leading", trailing: "cs.trailing", swap: "swapped" };
export function zA(z: Z): string {
  switch (z.k) {
    case "name": return z.n;
    case "lit": return z.n < 0 ? `(negsuc ${-z.n - 1})` : `(pos ${z.n})`;
    case "add": return `(${zA(z.a)} +ℤ ${zA(z.b)})`;
    case "sub": return `(${zA(z.a)} -ℤ ${zA(z.b)})`;
    case "mul": return `(${zA(z.a)} *ℤ ${zA(z.b)})`;
    case "neg": return `(neg_ℤ ${zA(z.a)})`;
    case "abs": return `(pos (magnitude ${zA(z.a)}))`;
    case "if": return `(cond ${bA(z.c)} ${zA(z.a)} ${zA(z.b)})`;
    case "rest": return `(cv.rest ${zA(z.a)})`;
    case "bytes": return "(pos (cv.bytes_in T))";
    case "bits": return `(pos (${counts[z.f]} (width ${z.ty}) (modulo ${zA(z.a)} (2 ^ width ${z.ty}))))`;
  }
}
export function bA(b: B): string {
  switch (b.k) {
    case "bname": return b.n;
    case "is": return String(b.v);
    case "lt": return `(ltb_ℤ ${zA(b.a)} ${zA(b.b)})`;
    case "le": return `(leb_ℤ ${zA(b.a)} ${zA(b.b)})`;
    case "eq": return `(eqb_ℤ ${zA(b.a)} ${zA(b.b)})`;
    case "ltw": return `(ltb ${b.a} ${b.b})`;
    case "lew": return `(leb ${b.a} ${b.b})`;
    case "eqw": return `(eqb ${b.a} ${b.b})`;
    case "even": return `(cv.even ${zA(b.a)})`;
    case "not": return `(not ${bA(b.a)})`;
    case "and": return `(${bA(b.a)} && ${bA(b.b)})`;
    case "or": return `(${bA(b.a)} || ${bA(b.b)})`;
    case "same": return `(beq ${bA(b.a)} ${bA(b.b)})`;
    case "ifb": return `(cond ${bA(b.c)} ${bA(b.a)} ${bA(b.b)})`;
  }
}
const types: Record<string, string> = { Int: "op.ty int64", Int64: "op.ty int64", T: "op.ty T", Bool: "op.bool_t", Integer: "op.integer_t" };
/** Functions of `Core` that Base's methods get by `Core.NAME`. */
export const cores: Record<string, string> = { "Core.ifelse": "op.choice", "Core.sizeof": "op.sizeof_f" };
export function vA(v: V): string {
  switch (v.t) {
    case "num": return `(num ${v.ty} ${zA(v.z)})`;
    case "bool": return `(bool ${bA(v.b)})`;
    case "chr": return `(chr ${v.w})`;
    case "missing": return "op.missing_v";
    case "type": { const t = types[v.ty]; if (!t) throw new Error("type " + v.ty); return `(${t})`; }
    case "symbol": return `(symbol (bytes "${v.n}"))`;
    case "module": return "op." + v.n.toLowerCase() + "_v";
    case "fn": return cores[v.n] ?? v.n;
    case "pick": return v.a.t === "chr" && v.b.t === "chr" ? `(chr (cond ${bA(v.c)} ${v.a.w} ${v.b.w}))` : `(cond ${bA(v.c)} ${vA(v.a)} ${vA(v.b)})`;
    case "tuple": return `(tuple (of_list (${v.vs.map(vA).concat("[]").join(" ∷ ")})))`;
  }
}

// ---- Julia: integers as `BigInt`, `n` the type's width; the value is `wrap(T, z)`

export function zJ(z: Z): string {
  switch (z.k) {
    case "name": return z.n;
    case "lit": return `big(${z.n})`;
    case "add": return `(${zJ(z.a)} + ${zJ(z.b)})`;
    case "sub": return `(${zJ(z.a)} - ${zJ(z.b)})`;
    case "mul": return `(${zJ(z.a)} * ${zJ(z.b)})`;
    case "neg": return `(-${zJ(z.a)})`;
    case "abs": return `abs(${zJ(z.a)})`;
    case "if": return `(${bJ(z.c)} ? ${zJ(z.a)} : ${zJ(z.b)})`;
    case "rest": return `(${zJ(z.a)} - 2 * div(${zJ(z.a)}, 2))`;
    case "bytes": return "big(length(reinterpret(UInt8, [typemax(T)])))";
    case "bits": return `word_${z.f}(${zJ(z.a)}, bitwidth(${z.ty === "T" ? "T" : "Int64"}))`;
  }
}
export function bJ(b: B): string {
  switch (b.k) {
    case "bname": return b.n;
    case "is": return String(b.v);
    case "lt": return `(${zJ(b.a)} < ${zJ(b.b)})`;
    case "le": return `(${zJ(b.a)} <= ${zJ(b.b)})`;
    case "eq": return `(${zJ(b.a)} == ${zJ(b.b)})`;
    case "ltw": return `(word(${b.a}) < word(${b.b}))`;
    case "lew": return `(word(${b.a}) <= word(${b.b}))`;
    case "eqw": return `(word(${b.a}) == word(${b.b}))`;
    case "even": return `(mod(${zJ(b.a)}, 2) == 0)`;
    case "not": return `(!${bJ(b.a)})`;
    case "and": return `(${bJ(b.a)} && ${bJ(b.b)})`;
    case "or": return `(${bJ(b.a)} || ${bJ(b.b)})`;
    case "same": return `(${bJ(b.a)} == ${bJ(b.b)})`;
    case "ifb": return `(${bJ(b.c)} ? ${bJ(b.a)} : ${bJ(b.b)})`;
  }
}
export function vJ(v: V): string {
  switch (v.t) {
    case "num": return `wrap(${v.ty === "T" ? "T" : v.ty === "int64" ? "Int64" : "promote_type(T, Int64)"}, ${zJ(v.z)})`;
    case "bool": return bJ(v.b);
    case "chr": return v.w;
    case "missing": return "missing";
    case "type": return v.ty;
    case "pick": return `(${bJ(v.c)} ? ${vJ(v.a)} : ${vJ(v.b)})`;
    case "tuple": return v.vs.length ? `(${v.vs.map(vJ).join(", ")},)` : "()";
    case "fn": return v.n;
    default: throw new Error("no Julia for " + v.t);
  }
}

// ---- Words

const op: Record<string, string> = { add: "+", sub: "−", mul: "·", lt: "<", le: "≤", eq: "=", ltw: "<", lew: "≤", eqw: "=", and: "and", or: "or", same: "=" };
const inner = (s: string) => (/^[\w−|]+$|^\(.*\)$/.test(s) ? s : `(${s})`);
export function zW(z: Z): string {
  switch (z.k) {
    case "name": return z.n;
    case "lit": return String(z.n).replace("-", "−");
    case "add": case "sub": case "mul": return `${inner(zW(z.a))} ${op[z.k]} ${inner(zW(z.b))}`;
    case "neg": return `−${inner(zW(z.a))}`;
    case "abs": return `|${zW(z.a)}|`;
    case "if": return `${zW(z.a)} if ${bW(z.c)}, else ${zW(z.b)}`;
    case "rest": return `what is left of ${inner(zW(z.a))} after halving, with its sign`;
    case "bytes": return "the number of bytes of `T`";
    case "bits": return { ones: "the number of ones in", leading: "the number of zeros at the top of", trailing: "the number of zeros at the bottom of", swap: "the bytes turned round of" }[z.f] + ` ${inner(zW(z.a))}'s word`;
  }
}
export function bW(b: B): string {
  switch (b.k) {
    case "bname": return b.n;
    case "is": return String(b.v);
    case "lt": case "le": case "eq": return `${zW(b.a)} ${op[b.k]} ${zW(b.b)}`;
    case "ltw": case "lew": case "eqw": return `${b.a} ${op[b.k]} ${b.b}`;
    case "even": return `${zW(b.a)} is even`;
    case "not": return b.a.k === "even" ? `${zW(b.a.a)} is odd` : b.a.k === "eq" || b.a.k === "eqw" ? bW(b.a).replace("=", "≠") : b.a.k === "same" ? bW(b.a).replace(" = ", " ≠ ") : `not ${inner(bW(b.a))}`;
    case "and": case "or": case "same": return `${inner(bW(b.a))} ${op[b.k]} ${inner(bW(b.b))}`;
    case "ifb": return `${bW(b.a)} if ${bW(b.c)}, else ${bW(b.b)}`;
  }
}
/** Results that two's complement can change say so: `wraps` is false where the value always fits. */
export function vW(v: V): string {
  switch (v.t) {
    case "num": return zW(v.z) + (fitting(v.z) ? "" : ", wrapped") + (v.ty === "int64" ? ", as an Int" : v.ty === withInt ? ", as a `T` of 64 bits at least" : "");
    case "bool": return bW(v.b);
    case "chr": return v.w;
    case "missing": return "missing";
    case "type": return v.ty;
    case "pick": return `${vW(v.a)} if ${bW(v.c)}, else ${vW(v.b)}`;
    case "tuple": return `(${v.vs.map(vW).join("; ")})`;
    case "fn": return v.n in cores ? `Core's own \`${v.n.slice(5)}\`` : `the function \`${v.n}\``;
    default: return v.t;
  }
}
function fitting(z: Z): boolean {
  return z.k === "name" || z.k === "lit" || z.k === "bits" || z.k === "rest" || z.k === "bytes" || (z.k === "if" && fitting(z.a) && fitting(z.b));
}

/** Names replaced by expressions, in all kinds at once. */
export type Env = Record<string, V>;
export function zS(z: Z, e: Env): Z {
  switch (z.k) {
    case "name": { const v = e[z.n]; if (!v) return z; if (v.t !== "num") throw new Error(`${z.n} is no number`); return v.z; }
    case "lit": return z;
    case "add": case "sub": case "mul": return { k: z.k, a: zS(z.a, e), b: zS(z.b, e) };
    case "neg": case "abs": case "rest": return { k: z.k, a: zS(z.a, e) };
    case "bytes": return z;
    case "if": return { k: "if", c: bS(z.c, e), a: zS(z.a, e), b: zS(z.b, e) };
    case "bits": return { ...z, a: zS(z.a, e) };
  }
}
export function bS(b: B, e: Env): B {
  const w = (n: string) => { const v = e[n]; return v?.t === "chr" ? v.w : n; };
  switch (b.k) {
    case "bname": { const v = e[b.n]; if (!v) return b; if (v.t !== "bool") throw new Error(`${b.n} is no truth value`); return v.b; }
    case "is": return b;
    case "lt": case "le": case "eq": return { k: b.k, a: zS(b.a, e), b: zS(b.b, e) };
    case "ltw": case "lew": case "eqw": return { k: b.k, a: w(b.a), b: w(b.b) };
    case "even": return { k: "even", a: zS(b.a, e) };
    case "not": return not(bS(b.a, e));
    case "and": return and(bS(b.a, e), bS(b.b, e));
    case "or": return or(bS(b.a, e), bS(b.b, e));
    case "same": return same(bS(b.a, e), bS(b.b, e));
    case "ifb": return { k: "ifb", c: bS(b.c, e), a: bS(b.a, e), b: bS(b.b, e) };
  }
}
export function vS(v: V, e: Env): V {
  switch (v.t) {
    case "num": return { t: "num", ty: v.ty, z: zS(v.z, e) };
    case "bool": return { t: "bool", b: bS(v.b, e) };
    case "chr": { const u = e[v.w]; return u ?? v; }
    case "pick": return { t: "pick", c: bS(v.c, e), a: vS(v.a, e), b: vS(v.b, e) };
    case "tuple": return { t: "tuple", vs: v.vs.map(u => vS(u, e)) };
    default: return v;
  }
}

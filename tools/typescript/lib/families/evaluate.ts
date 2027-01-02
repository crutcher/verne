// Runs a method's lowered code on expressions: which laws of calls it uses, which names it reads, and what it returns.
import { type B, type Env, type Ty, type V, type Z, bA, bits, bool, choose, eq, is, le, lit, lt, neg, not, num, pick, vA, vS, zA } from "./terms";
import * as t from "./terms";

/** A parameter's kind: an integer of the family's type, an `Int64`, a `Bool`, a `Char`, or one value: `missing`, `Core`, `:ifelse`, `:sizeof`. */
export type Kind = "T" | "int64" | "bool" | "chr" | Constant;
type Constant = "type" | "missing" | "core" | "ifelse" | "sizeof";
const constants: Record<Constant, V> = { type: { t: "type", ty: "T" }, missing: { t: "missing" }, core: { t: "module", n: "core" }, ifelse: { t: "symbol", n: "ifelse" }, sizeof: { t: "symbol", n: "sizeof" } };
export const constant = (k: Kind): k is Constant => k in constants;
export interface Code { f: string; args: string; sp: string[]; nargs: number; va: boolean; slots: string[]; code: string[];
  /** Whether every other method of Base misses a call of these types by its signature alone, so that types made later change nothing. */
  settled: boolean; builtin: boolean }
/** Half of the ten types: the signed ones or the unsigned ones, `Int64` or the nine others. */
export type Only = "signed" | "unsigned" | "int64" | "sized";
export const halves: [Only, Only][] = [["signed", "unsigned"], ["int64", "sized"]];
/** The half as a condition on `T`. */
export const onlyA = (o: Only) => (o === "signed" || o === "unsigned" ? `signed T ≡ ${o === "signed"}` : `cv.same_type int64 T ≡ ${o === "int64"}`);
/** Whether the `i`th type, in the order of `by_type`, is in the half. */
export const inHalf = (o: Only, i: number) => (o === "signed" ? i % 2 === 0 : o === "unsigned" ? i % 2 === 1 : (o === "int64") === (i === 0));
/** A law's conditions of range: a parameter in the range of its own type, or, as `y'`, in that of `T`. */
export const fitting = (n: string, m: Method) => (n.endsWith("'") ? { of: n[0]!, n: "t", t: `In T ${n[0]}` } : { of: n, n: "abc"[params.indexOf(n)]!, t: `In ${m.args[params.indexOf(n)]} ${n}` });
export interface Method {
  /** The function as Julia names it, and the law's name. */
  f: string; id: string; args: Kind[];
  /** For some of the types alone. */
  only?: Only;
  /** What a reader wants to know of the result; the code's own if left out. `bridge` proves them equal. */
  result?: V; bridge?: string;
  /** The common law of the two halves before it. */
  join?: boolean;
  /** Its callers name it in the call itself, so the law is about the name. */
  named?: boolean;
}
/** A law that the generator made. */
export interface Law { m: Method; result: V; fits: string[]; d: number; e: number; file: string; names: string[] }
/** Why the generator can't do a method: the kind of reason, and what it met. */
export class Cannot extends Error { constructor(public kind: string, public what: string) { super(`${kind}: ${what}`); } }

export const params = ["x", "y", "z"];
export const symbol = (k: Kind, n: string): V =>
  k === "T" || k === "int64" ? num(k, t.name(n)) : k === "bool" ? bool(t.flag(n)) : k === "chr" ? { t: "chr", w: n } : constants[k];

/** One step of a proof's script, with its fact. */
export type Step = { s: "go"; n: number } | { s: "reads"; v: string; fact: string } | { s: "says"; v: V; p: string; fact: string } | { s: "pick"; b: boolean; fact: string };
/** What the law assumes of a process: the value of a name, or the law of a call. `at` proves it in the prelude; `of` is the name or the function called, for the table. */
export interface Need { field: string; type: string; at: string; of: { name: string } | { call: string; law?: Law; ty?: Ty; rest?: string } }
export interface Run { steps: Step[]; raw: V; needs: Need[]; values: string[]; d: number; e: number; N: number; procs: number; fits: string[]; tests: { b: B; is: boolean }[] }

const ids: Record<string, string> = { "<": "less", "<=": "most", "==": "equal", "!": "turn", "-": "minus", "+": "plus", "*": "times", "~": "flip", "%": "rest", "&": "both", "|": "either", "!=": "unequal", ">": "greater", ">=": "at_least", "∈": "among", "∉": "outside", "∋": "holding", "∌": "lacking", "⊻": "odd", "+%": "plus_wrapped", "-%": "minus_wrapped", "*%": "times_wrapped", "/": "over", "^": "power", in: "within" };
export const idOf = (f: string) => ids[f] ?? f.replace(/^_+/, "").replace(/\W/g, "_").toLowerCase();

/** The built-in functions with a law of their own in `Operators`, and the value that each name has. */
const builtins: Record<string, string> = {
  "<": "bu.less", "<=": "bu.at_most", "==": "bu.equal", "!": "bu.negate", "-": "bu.minus", "+": "bu.plus", "*": "bu.times",
  "~": "op.flip_f", "%": "bu.remainder", rem: "bu.remainder", "&": "op.both_f", typeof: "op.typeof_f", isa: "op.isa_f", convert: "op.convert_f",
  getglobal: "op.getglobal_f", Int: "op.ty int64", Bool: "op.bool_t", missing: "op.missing_v", Core: "op.core_v", Integer: "op.integer_t",
};
for (const i of ["add", "sub", "mul", "neg", "flipsign", "ctpop", "ctlz", "cttz", "bswap"]) builtins[i + "_int"] = `op.intrinsic (bytes "${i}_int")`;
export const valueOf = (f: string): string | undefined => builtins[f] && (builtins[f]!.includes(" ") ? `(${builtins[f]})` : builtins[f]);

/** A call's law and result. One that needs the process's own store is assumed, as `field`, and proved in the prelude. */
interface Said { law: string; res: V; need?: { field: string; type: string; at?: string } }
type Fit = (ty: Ty, z: Z) => string;
const shape = (vs: V[]) => vs.map(v => (v.t === "num" ? v.ty : v.t === "type" ? "type:" + v.ty : v.t)).join(" ");
const Z_ = (v: V): Z => { if (v.t !== "num") throw new Cannot("an argument that isn't a number", v.t); return v.z; };
const B_ = (v: V): B => { if (v.t !== "bool") throw new Cannot("an argument that isn't a Bool", v.t); return v.b; };

/** The law of a built-in operator at these arguments, in the process `p`. */
export function operator(f: string, vs: V[], p: string, fit: Fit, only?: Only): Said | undefined {
  const at = `bs w ${p}`, s = shape(vs), [x, y] = vs as [V, V];
  const order = (one: string, r: (a: Z, b: Z) => B): Said | undefined => {
    if (x?.t !== "num" || y?.t !== "num" || vs.length !== 2) return undefined;
    const law = x.ty === y.ty ? `${one} ${at} ${x.ty}` : x.ty === "T" ? `${one}0 ${at} T` : `${one === "op.less" ? "op.more0" : one + "1"} ${at} T`;
    return law ? { law: `${law} ${zA(x.z)} ${zA(y.z)} ${fit(x.ty, x.z)} ${fit(y.ty, y.z)}`, res: bool(r(x.z, y.z)) } : undefined;
  };
  const two = (law: string, r: (a: Z, b: Z) => Z): Said | undefined =>
    s === "T T" || s === "int64 int64" ? { law: `${law} ${at} ${(x as { ty: Ty }).ty} ${zA(Z_(x))} ${zA(Z_(y))}`, res: num((x as { ty: Ty }).ty, r(Z_(x), Z_(y))) } : undefined;
  const one = (law: string, r: (a: Z) => Z): Said | undefined =>
    s === "T" || s === "int64" ? { law: `${law} ${at} ${s} ${zA(Z_(x))}`, res: num(s as Ty, r(Z_(x))) } : undefined;
  const plain = (law: string, kind: string, k: "lt" | "le" | "eq"): Said | undefined => {
    if (s === "chr chr" && x.t === "chr" && y.t === "chr") return { law: `op.${law}_chr ${at} ${x.w} ${y.w}`, res: bool({ k: (k + "w") as "ltw", a: x.w, b: y.w }) };
    if (s === "bool bool") { const a = B_(x), b = B_(y); return { law: `op.${law}_bool ${at} ${bA(a)} ${bA(b)}`, res: bool(k === "lt" ? t.and(not(a), b) : k === "le" ? t.or(not(a), b) : t.same(a, b)) }; }
    return undefined;
  };
  switch (f) {
    case "<": return order("op.less", lt) ?? plain("less", "", "lt");
    case "<=": return order("op.most", le) ?? plain("most", "", "le");
    case "==": return order("op.equal", eq) ?? plain("equal", "", "eq");
    case "!": return s === "bool" ? { law: `bu.turns ${at} ${bA(B_(x))}`, res: bool(not(B_(x))) } : undefined;
    case "+": return vs.length === 1 ? one("op.itself", z => z) : two("op.plus", t.add);
    case "&": return s === "bool bool" ? { law: `op.both_bool ${at} ${bA(B_(x))} ${bA(B_(y))}`, res: bool(t.and(B_(x), B_(y))) } : undefined;
    case "-": return vs.length === 1 ? one("op.negate", neg) : two("op.minus", t.sub);
    case "*": return two("op.times", t.mul);
    case "~": return one("op.bitnot", z => t.sub(lit(-1), z));
    case "add_int": return two("op.cadd", t.add);
    case "sub_int": return two("op.csub", t.sub);
    case "mul_int": return two("op.cmul", t.mul);
    case "neg_int": return one("op.cneg", neg);
    case "ctpop_int": return one("op.ctpop", z => bits("ones", (x as { ty: Ty }).ty, z));
    case "ctlz_int": return one("op.ctlz", z => bits("leading", (x as { ty: Ty }).ty, z));
    case "cttz_int": return one("op.cttz", z => bits("trailing", (x as { ty: Ty }).ty, z));
    case "flipsign_int": return s === "T T" ? { law: `op.cflip ${at} T s ${zA(Z_(x))} ${zA(Z_(y))} ${fit("T", Z_(x))} ${fit("T", Z_(y))}`, res: num("T", pick(lt(Z_(y), lit(0)), neg(Z_(x)), Z_(x))) } : undefined;
    case "Integer": return s === "T" ? { law: "", res: x, need: { field: "integer_law", type: `cl.Calls ${at} ${p} (literal op.integer_t) (${vA(x)} ∷ []) ${vA(x)} 0 0`, at: `FamilyTypes.integer T ${zA(Z_(x))}` } } : undefined;
    case "rem": return s === "T int64" && y.t === "num" && y.z.k === "lit" && y.z.n === 2 ? { law: `FamilyTypes.rem-two ${at} T ${zA(Z_(x))} ${fit("T", Z_(x))}`, res: num(t.withInt, t.rest(Z_(x))) } : undefined;
    case "isa": {
      if (s !== "int64 type:T" || !only || (only !== "int64" && only !== "sized")) return undefined;
      const call = (b: string, q: string) => `cl.Calls ${q} (literal op.isa_f) (${vA(x)} ∷ ${vA(y)} ∷ []) (bool ${b}) 0 0`, yes = only === "int64";
      return { law: "", res: bool(is(yes)), need: { field: "isa_law", type: call(String(yes), `${at} ${p}`), at: `subst (λ q. ${call("q", "bs0 w0 wm.warm wm.warm")}) s (FamilyTypes.isa-is int64 T ${zA(Z_(x))})` } };
    }
    case "convert": {
      if (s !== "type:T int64") return undefined;
      const z = Z_(y), res = num("T", z);
      return { law: "", res, need: { field: "convert_law", type: `cl.Calls ${at} ${p} (literal op.convert_f) (${vA(x)} ∷ ${vA(y)} ∷ []) ${vA(res)} 0 0`, at: `FamilyTypes.convert-is int64 T ${zA(z)} ${fit("int64", z)} ${fit("T", z)}` } };
    }
    case "Core.sizeof": {
      const res = num("int64", { k: "bytes" });
      return s === "T" ? { law: "", res, need: { field: "sizeof_law", type: `cl.Calls ${at} ${p} (literal op.sizeof_f) (${vA(x)} ∷ []) ${vA(res)} 0 0`, at: `FamilyTypes.bytes-of T ${zA(Z_(x))}` } } : undefined;
    }
    case "core.typeassert": {
      if (s === "T type:T") return { law: "", res: x, need: { field: "is_T", type: `cl.Calls ${at} ${p} (global core (bytes "typeassert")) (${vA(x)} ∷ ${vA(y)} ∷ []) ${vA(x)} 0 0`, at: `FamilyTypes.asserted T ${zA(Z_(x))}` } };
      const kind = s === "int64 type:Int" ? "int" : s === "bool type:Bool" ? "bool" : undefined;
      return kind && { law: "", res: x, need: { field: `is_${kind}`, type: `cl.Calls ${at} ${p} (global core (bytes "typeassert")) (${vA(x)} ∷ ${vA(y)} ∷ []) ${vA(x)} 0 0` } };
    }
    case "core.tuple": {
      const res: V = { t: "tuple", vs };
      if (!vs.length) return { law: `op.empty ${at}`, res };
      if (vs.length === 2 && x.t === "num" && y.t === "num" && x.ty === y.ty) return { law: `op.pair ${at} ${x.ty} ${zA(x.z)} ${zA(y.z)}`, res };
      return s === "bool bool" ? { law: `op.pair_bool ${at} ${bA(B_(x))} ${bA(B_(y))}`, res } : undefined;
    }
    case "Core.ifelse": {
      if (x?.t !== "bool" || vs.length !== 3) return undefined;
      const [, a, b] = vs as [V, V, V], res = choose(x.b, a, b), c = bA(x.b);
      if (a.t === "num" && b.t === "num" && a.ty === b.ty) return { law: `op.choose ${at} ${a.ty} ${c} ${zA(a.z)} ${zA(b.z)}`, res };
      if (a.t === "chr" && b.t === "chr") return { law: `op.choose_chr ${at} ${c} ${a.w} ${b.w}`, res };
      if (a.t === "missing" && b.t === "bool") return { law: "", res, need: { field: "core_missing_or", type: `cl.Calls ${at} ${p} (literal op.choice) (bool ${c} ∷ op.missing_v ∷ bool ${bA(b.b)} ∷ []) ${vA(res)} 0 0`, at: `nm.core_missing_or ${c} ${bA(b.b)}` } };
      if (a.t === "bool" && b.t === "missing") return { law: "", res, need: { field: "core_or_missing", type: `cl.Calls ${at} ${p} (literal op.choice) (bool ${c} ∷ bool ${bA(a.b)} ∷ op.missing_v ∷ []) ${vA(res)} 0 0`, at: `nm.core_or_missing ${c} ${bA(a.b)}` } };
      return a.t === "bool" && b.t === "bool" ? { law: `op.choose_bool ${at} ${c} ${bA(a.b)} ${bA(b.b)}`, res } : undefined;
    }
    case "getglobal": {
      const n = y?.t === "symbol" ? y.n : "", v = t.cores["Core." + n];
      return s === "module symbol" && v && vA(x) === "op.core_v" ? { law: "", res: { t: "fn", n: "Core." + n }, need: { field: "core_" + n, type: `cl.Calls ${at} ${p} (literal op.getglobal_f) (op.core_v ∷ ${vA(y)} ∷ []) ${v} 0 0` } } : undefined;
    }
    default: return undefined;
  }
}

const literal = (o: string): V | undefined =>
  /^-?\d+$/.test(o) ? num("int64", lit(Number(o))) : o === "true" || o === "false" ? bool(is(o === "true")) : o.startsWith(":") ? { t: "symbol", n: o.slice(1) } : o === "nothing" ? undefined : undefined;

/** Runs `c` on the parameters of `m`. `path` has the answers to the tests that depend on the arguments. */
export function run(m: Method, c: Code, laws: Law[], file: string, path: boolean[] = []): Run {
  if (c.va) throw new Cannot("any number of arguments", "a method with `...`");
  const ssa = new Map<number, V>(), slots = new Map<number, V>();
  m.args.forEach((k, i) => slots.set(i + 2, symbol(k, params[i]!)));
  const r: Run = { steps: [], raw: bool(is(false)), needs: [], values: [], d: 0, e: 0, N: 0, procs: 0, fits: [], tests: [] };
  const P = () => (r.procs ? "p" + r.procs : "p");
  const fit: Fit = (ty, z) => {
    if (z.k === "name") { const i = params.indexOf(z.n); if (ty === "T" && m.args[i] === "int64") { if (!r.fits.includes(z.n + "'")) r.fits.push(z.n + "'"); return "t"; } if (!r.fits.includes(z.n)) r.fits.push(z.n); return "abc"[i]!; }
    if (z.k === "lit") return ty === "int64" ? "omega" : z.n === 0 ? `(ig.zero-in ${ty})` : z.n === 1 ? `(ig.one-in ${ty})` : raise("a range to prove", `${z.n} in the type`);
    if (z.k === "rest" && ty === t.withInt && z.a.k === "name") return `(cv.rest-in T ${z.a.n} ${fit("T", z.a)})`;
    if (z.k === "bits" && z.f !== "swap" && (ty === z.ty || ty === "int64")) return ty === z.ty ? `(ct.${z.f}-in ${ty} ${zA(z.a)})` : `(ct.${z.f}-in64 ${z.ty} ${zA(z.a)})`;
    return raise("a range to prove", t.zW(z));
  };
  const raise = (k: string, w: string): never => { throw new Cannot(k, w); };
  const need = (field: string, type: string, at: string, of: Need["of"]): string => {
    const old = r.needs.find(x => x.type === type); if (old) return old.field;
    let f = field, i = 1; while (r.needs.some(x => x.field === f)) f = field + ++i;
    r.needs.push({ field: f, type, at, of }); return f;
  };
  const got = (o: string): V => {
    if (o.startsWith("%")) return ssa.get(Number(o.slice(1))) ?? raise("an undefined value", o);
    if (/^_\d+$/.test(o)) return slots.get(Number(o.slice(1))) ?? raise("an undefined value", o);
    if (o.startsWith("$")) return { t: "type", ty: /^(Int8|UInt8|Int64)$/.test(c.sp[Number(o.slice(1)) - 1] ?? "") && (m.args[0] === "T" || m.args[0] === "type") ? "T" : c.sp[Number(o.slice(1)) - 1]! };
    return literal(o) ?? raise("an operand", o);
  };
  const plain = () => { const l = r.steps.at(-1); if (l?.s === "go") l.n++; else r.steps.push({ s: "go", n: 1 }); };
  const calls: { at: number; i: number; args: string; law: string; held: string }[] = [];
  const call = (ops: string[], pc: number, steps: number): V => {
    const head = ops[0]!, vs = ops.slice(1).map(got);
    const named = head.startsWith("core.") || head.startsWith("."); const fv = named ? undefined : got(head);
    if (!named && fv!.t !== "fn") raise("a call of a value that isn't a function", fv!.t);
    const f = named ? head : (fv as { n: string }).n;
    if (f === "core._apply_iterate") raise("a splat", "f(xs...)");
    const before = P();
    let said: Said | undefined; let d = 0, e = 0;
    if (f === "%" && /^T type:(Int|T)$/.test(shape(vs)) && vs[0]!.t === "num") {
      const z = vs[0]!.z, to: Ty = shape(vs) === "T type:T" ? "T" : "int64", res = num(to, z);
      const q = need("cast_law", `cl.Calls bs w ${before} ${before} (literal bu.remainder) (${vA(vs[0]!)} ∷ op.ty ${to} ∷ []) ${vA(res)} 1 8`, `FamilyCasts.cast T ${to} ${zA(z)} ${fit("T", z)}`, { call: f });
      said = { law: `(N.${q})`, res }; d = 1; e = 8;
    } else if (f === "typeof" && vs.length === 1 && vs[0]!.t === "num" && vs[0]!.ty === "T") {
      const q = need("typeof_law", `cl.Calls bs w ${before} ${before} (literal op.typeof_f) (${vA(vs[0]!)} ∷ []) (op.ty T) 0 0`, `FamilyTypes.typeof-is T ${zA(vs[0]!.z)}`, { call: f });
      said = { law: `(N.${q})`, res: { t: "type", ty: "T" } };
    } else said = operator(f, vs, before, fit, m.only);
    if (said?.need) said = { law: `N.${need(said.need.field, said.need.type, said.need.at ?? `nm.${said.need.field}${said.res.t === "num" ? " " + zA(said.res.z) : said.res.t === "bool" ? " " + bA(said.res.b) : ""}`, { call: f })}`, res: said.res };
    if (!said) {
      const l = laws.find(l => same(l.m, f, vs, m));
      if (!l) raise(builtins[f] || named ? "a built-in function without a law" : "a method without a law", `${f}(${shape(vs).replaceAll("num ", "")})`);
      const env: Env = {}; vs.forEach((v, i) => { env[params[i]!] = v; });
      const at_ty = l!.m.args.findIndex(k => k === "T" || k === "type"), ty = at_ty < 0 ? undefined : (vs[at_ty] as { ty: Ty }).ty;
      let res = vS(l!.result, env); if (ty && ty !== "T") res = JSON.parse(JSON.stringify(vS(at_type(l!.result, ty), env))) as V;
      r.procs++; d = l!.d; e = l!.e;
      const id = idOf(f);
      const callee = named ? `(global base (bytes "${f.slice(1)}"))` : `(literal ${valueOf(f) ?? used(id)})`;
      const args = vs.map((v, i) => (constant(l!.m.args[i]!) ? "" : raw(v))).filter(Boolean).join(" ");
      const fits = l!.fits.map(n => { const v = vs[params.indexOf(n[0]!)]!; return v.t === "num" ? fit(n.endsWith("'") ? ty! : v.ty, v.z) : ""; }).join(" ");
      const where = l!.file === file ? "" : l!.file + ".";
      const q = need(`${id}_law`, `cl.Calls bs w ${before} ${P()} ${callee} (${vs.map(vA).concat("[]").join(" ∷ ")}) ${vA(res)} ${d} ${e}`,
        [`${where}${l!.m.id}`, ty ?? "", l!.m.only ? (ty === "int64" ? "refl" : "s") : "", args, fits].filter(Boolean).join(" "), { call: f, law: l!, ty, rest: [l!.m.only ? (ty === "int64" ? "refl" : "s") : "", args, fits].filter(Boolean).join(" ") });
      said = { law: `(N.${q})`, res };
    }
    r.d = Math.max(r.d, d); r.e = Math.max(r.e, e);
    const list = `(${ops.slice(1).map(operand).concat("[]").join(" ∷ ")})`;
    const K = `#${steps}#`; // the fuel that is left; known only at the end
    const fact = named
      ? `cl.at-name (${said.law}) refl S fa σ CODE ${list} _ d (rd.pad ${K} k) ${d ? "omega" : "omega"} omega refl refl refl`
      : `cl.at-value (${said.law}) S fa σ CODE ${operand(head)} ${list} _ d (rd.pad ${K} k) refl omega omega refl refl refl refl`;
    r.steps.push({ s: "says", v: said.res, p: P(), fact });
    return said.res;
  };
  const used = (id: string) => { if (!r.values.includes(id)) r.values.push(id); return id; };
  let pc = 1, steps = 0;
  for (;;) {
    if (++steps > 200) raise("a loop", "more than 200 steps");
    const s = c.code[pc - 1]; if (s === undefined) raise("an undefined value", "the code's end");
    const [w, ...rest] = s!.split(" ") as [string, ...string[]];
    if (w === "ret") { r.raw = got(rest[0]!); break; }
    if (w === "goto") { plain(); pc = Number(rest[0]); continue; }
    if (w === "unless") {
      const v = B_(got(rest[0]!));
      if (v.k === "is") plain();
      else { const way = path[r.tests.length]; if (way === undefined) throw new Cannot("a branch on an argument", t.bW(v)); r.steps.push({ s: "pick", b: way, fact: `ap bool h${r.tests.length}` }); r.tests.push({ b: v, is: way }); pc = way ? pc + 1 : Number(rest[1]); continue; }
      pc = v.v ? pc + 1 : Number(rest[1]); continue;
    }
    if (w === "newvar") { slots.delete(Number(rest[0])); plain(); pc++; continue; }
    if (w === "call") { ssa.set(pc, call(rest, pc, steps)); pc++; continue; }
    if (/^_\d+$/.test(w) && rest[0] === "=") {
      const i = Number(w.slice(1)); const v = rest[1] === "call" ? call(rest.slice(2), pc, steps) : got(rest[1]!);
      slots.set(i, v); ssa.set(pc, v); if (rest[1] !== "call") plain(); pc++; continue;
    }
    if (/^\.[^ ]+$/.test(w) && rest.length === 0) {
      const f = w.slice(1), b = valueOf(f), id = idOf(f); const v = b ?? used(id);
      const q = need(`${id}_is`, `read_in base w (bytes "${f}") (cl.hush ${P()}) ≡ ok ${v}`, `nm.${id}_at`, { name: f });
      r.steps.push({ s: "reads", v, fact: `N.${q}` });
      ssa.set(pc, f === "Int" || f === "Bool" ? { t: "type", ty: f } : f === "missing" ? { t: "missing" } : f === "Core" ? { t: "module", n: "core" } : { t: "fn", n: f }); pc++; continue;
    }
    if (rest.length === 0) { ssa.set(pc, got(w)); plain(); pc++; continue; }
    raise("a statement", s!);
  }
  r.N = steps + 3;
  for (const s of r.steps) if ("fact" in s) s.fact = s.fact.replace(/#(\d+)#/g, (_, n) => String(r.N - Number(n)));
  r.fits.sort();
  return r;
}
const at_type = (v: V, ty: Ty): V => JSON.parse(JSON.stringify(v).replaceAll('"ty":"T"', () => `"ty":"${ty}"`)) as V;
const raw = (v: V): string => (v.t === "num" ? zA(v.z) : v.t === "bool" ? bA(v.b) : v.t === "chr" ? v.w : vA(v));
function same(l: Method, f: string, vs: V[], m: Method): boolean {
  if ((l.named ? "." : "") + l.f !== f || l.args.length !== vs.length) return false;
  let ty: string | undefined;
  for (let i = 0; i < vs.length; i++) {
    const k = l.args[i]!, v = vs[i]!;
    if (k === "T") { if (v.t !== "num" || (ty && ty !== v.ty)) return false; ty = v.ty; }
    else if (k === "int64") { if (v.t !== "num" || v.ty !== "int64") return false; }
    else if (k === "core" || k === "ifelse" || k === "sizeof") { if (v.t !== (k === "core" ? "module" : "symbol") || v.n !== k) return false; }
    else if (k === "type") { if (v.t !== "type" || v.ty !== "T") return false; }
    else if (k !== v.t) return false;
  }
  return !l.only || (ty === "int64" ? l.only === "signed" : l.only === m.only);
}

/** An operand, in AnTT. */
export function operand(o: string): string {
  if (o.startsWith("%")) return `(ssa ${o.slice(1)})`;
  if (/^_\d+$/.test(o)) return `(slot ${o.slice(1)})`;
  if (o.startsWith("core.")) return `(global core (bytes "${o.slice(5)}"))`;
  if (/^\.\S/.test(o)) return `(global base (bytes "${o.slice(1)}"))`;
  const v = literal(o); if (!v) throw new Cannot("an operand", o);
  if (v.t === "num" && v.z.k === "lit") return `(literal (int ${v.z.n < 0 ? (1n << 64n) + BigInt(v.z.n) : v.z.n}))`;
  return `(literal ${vA(v)})`;
}
/** A statement, in AnTT, by `Families`' short forms. */
export function statement(s: string): string {
  const [w, ...r] = s.split(" ") as [string, ...string[]]; const list = (os: string[]) => `(${os.map(operand).concat("[]").join(" ∷ ")})`;
  if (w === "ret") return r[0] === "nothing" ? "fm.ends" : `fm.gives ${operand(r[0]!)}`;
  if (w === "goto") return `fm.goes ${r[0]}`;
  if (w === "unless") return `fm.unless ${operand(r[0]!)} ${r[1]}`;
  if (w === "newvar") return `fm.new ${r[0]}`;
  if (w === "call") return `fm.calls ${list(r)}`;
  if (/^_\d+$/.test(w) && r[0] === "=") return r[1] === "call" ? `fm.sets_to ${w.slice(1)} ${list(r.slice(2))}` : `fm.sets ${w.slice(1)} ${operand(r[1]!)}`;
  if (w.startsWith("$")) return `fm.param ${w.slice(1)}`;
  if (r.length === 0) return `fm.has ${operand(w)}`;
  throw new Cannot("a statement", s);
}

// Extend the branch walk of next-method/whole.ts. Read the generated paths,
// guess a decreasing quantity and let AnTT check every edge of the induction.
// The only output that counts is a checked application of measured.

import { atom, check, group, part, show, terms, text, type Term } from "../../plain-rattle/tools/plain";

type Tree = Term[];
export type Interval = {lo: string, hi: string};
type Rank = {
  kind: string, facts: string[], start: string,
  extra?: boolean, bits?: boolean, length?: boolean, written?: number
};

function nodes(t: Tree): Tree[] {
  if (t[0] !== "cond") return [t];
  return [t, ...nodes(group(t[2]!)), ...nodes(group(t[3]!))];
}

// Read a test and check the back edges before trying a proof. The facts
// describe an arbitrary visit with f smaller visits still available.
function guess(head: string, names: string[], body: Tree, entry: Tree): Rank {
  const paths = nodes(body);
  const edges = paths.filter(t => t[0] === head);
  const initial = nodes(entry).find(t => t[0] === head);
  check(initial, "No direct entry into "+head);
  const start = (v: string) => show(initial[2 + names.indexOf(v)]!);
  const changedTo = (v: string, expr: string) => names.includes(v) &&
    edges.every(e => show(e[2 + names.indexOf(v)]!) === expr);
  for (const t of paths) {
    if (t[0] !== "cond") continue;
    let test = group(t[1]!);
    if (test[0] === "cond" && test[2] === "true" && test[3] === "false") test = group(test[1]!);
    const [op, a, b] = test;
    if (op === "eqb" && typeof a === "string") {
      if (b === "0" && names.includes(a) && edges.every(e => [
        "("+a+" / 2)", "(sub "+a+" (add ("+a+" / 2) 1))",
      ].includes(show(e[2 + names.indexOf(a)]!)))) {
        return {kind: "halve "+a, start: "64", bits: true, facts: [a+" < 2 ^ 64", a+" < 2 ^ f"]};
      }
      if (typeof b === "string" && changedTo(a, "(add "+a+" 1)") && changedTo(b, b)) {
        return {kind: "count "+a+" to "+b, start: start(b), length: start(b) === "(len xs0)",
          facts: [a+" ≤ "+b, b+" < 2 ^ 64", b+" ≤ "+a+" + f"]};
      }
      if (Array.isArray(b) && b[0] === "sub" && names.includes(a)) {
        const h = atom(b[1]!), unit = atom(b[2]!);
        return {kind: "bisect "+a+".."+h, start: "63", bits: true,
          facts: [unit+" ≡ 1", a+" < "+h, h+" < 2 ^ 63", h+" ≤ "+a+" + 2 ^ f"]};
      }
    }
    // A positive signed word that counts down. Arithmetic shifts may
    // elaborate to a conditional. Let the checker establish strict descent.
    if (op === "less" && a === "0" && typeof b === "string" && names.includes(b)) {
      return {kind: "decrease "+b, start: start(b), facts: [b+" ≤ f"]};
    }
    if (op === "ltb" && Array.isArray(a) && a[0] === "sub" && a[2] === "1"
        && typeof a[1] === "string" && changedTo(a[1], "(add "+a[1]+" 1)")
        && Array.isArray(b) && b[0] === "len" && typeof b[1] === "string" && names.includes(b[1])) {
      const i = a[1], n = show(b);
      const written = changedTo(b[1], b[1]) ? undefined : 2+names.indexOf(b[1]);
      return {kind: "scan "+i+" through "+n, start: "(len xs0)", extra: true, length: true, written,
        facts: ["0 < "+i, i+" < 2 ^ 64", n+" < 2 ^ 63", n+" + 1 ≤ "+i+" + f"]};
    }
  }
  throw Error("No ranking template for "+head);
}

// Keep only the names used by the new proof, as in checker.ts.
function imports(lines: string[], code: string): string {
  const names = new Map<string, Set<string>>();
  const words = new Set(code.split(/[\s()\[\],]+/));
  for (const line of lines) {
    const [, from, list] = /^from (\S+) use (.*)$/.exec(line)!;
    for (const name of list!.split(", ")) {
      const used = name === "[]" || name === "◌∷◌" ? code.includes("[") : words.has(name.replaceAll("◌", ""));
      if (!used) continue;
      if (!names.has(from!)) names.set(from!, new Set());
      names.get(from!)!.add(name);
    }
  }
  return [...names].map(([from, ns]) => "from "+from+" use "+[...ns].join(", ")).join("\n");
}

// Even a nested loop can have an exit before the first back edge. Prove
// that exit on the actual top-level call, with the test as a visible guard.
export function firstExit(s: string, mod: string) {
  const entry = terms(part(s, /^plain f .+? = (.+)$/m));
  check(typeof entry[0] === "string" && /^from\d+$/.test(entry[0]) && s.includes("pub tracks :"),
    "No direct entry with Tracks");
  const row = new RegExp("^ *"+entry[0]+" \\(suc f\\) (.+?) = (.+)$", "m").exec(s);
  check(row, "No head equation");
  const args = new Map(row[1]!.split(" ").map((x,i) => [x,entry[i+2]!]));
  const subst = (t: Term): Term => Array.isArray(t) ? t.map(subst) : args.get(t) ?? t;
  const t = terms(row[2]!).map(subst);
  check(t[0] === "cond", "No head test");
  const side = [2,3].find(i => group(t[i]!)[0] === "some");
  check(side, "No immediate exit");
  const value = show(group(t[side]!)[1]!);
  const test = group(t[1]!);
  const guard = show(test[0] === "cond" && test[2] === "true" && test[3] === "false" ? test[1]! : test);
  const params = part(s, /^abbrev pub plain : ℕ → (.+) → Option Val$/m);
  const vs = part(s, /^plain f (.+?) =/m);
  const condition = guard+" ≡ "+(side === 2 ? "true" : "false");
  const proof = `pub covered : ${params} → ${condition} → Ends (launched ${vs}) (returned ${value})
covered ${vs} guard = (tracks ${vs} 1).0 ${value} (rw guard refl)
`;
  const lines = s.split("\n").filter(l => l.startsWith("from "));
  lines.push("from unknown.Common use Ends", "from julia.State use returned",
    "from unknown."+mod+" use launched, tracks");
  return {code: imports(lines, proof)+"\n\n"+proof, condition, value};
}

// For a positive signed argument halved at each visit, f more shifts
// suffice if its low 63 bits are below 2^f. Spend one unit of the output
// budget on each visit. The checker must prove this for the actual updates.
function intervalRank(body: Tree, head: string, range: Interval): Rank {
  const test = group(body[1]!);
  check(body[0] === "cond" && test[0] === "less" && test[1] === "0", "Need a positive signed guard");
  const n = atom(test[2]!);
  const done = group(body[3]!);
  const result = group(done[1]!);
  check(done[0] === "some" && result[0] === "i", "Need a word result");
  const r = atom(result[1]!);
  check(nodes(body).some(t => t[0] === head && t.slice(2).some(a => show(a) === "("+n+" / 2)")),
    "Interval rule needs a right shift by one");
  return {kind: "halve "+n+" and bound "+r, start: "63", bits: true,
    facts: [n+" < 2 ^ 64", n+" % 2 ^ 63 < 2 ^ f", range.lo+" ≤ "+r, r+" + f ≤ "+range.hi]};
}

export function generate(s: string, mod: string, range?: Interval) {
  const entry = terms(part(s, /^plain f .+? = (.+)$/m));
  const heads = [...s.matchAll(/^ *(from\d+(?:_\d+)?) \(suc f\) (.+?) = (.+)$/gm)]
    .map(([, id, args, rhs]) => ({id: id!, args: args!, body: terms(rhs!)}));
  const loops = heads.filter(h => nodes(h.body).some(t => t[0] === h.id));
  check(loops.length === 1 && heads.every(h => loops.includes(h) || h.body[0] === "some"), "Need one loop and optionally a final return head");
  const {id, args, body} = loops[0]!;
  const rank = range ? intervalRank(body, id, range) : guess(id, args.split(" "), body, entry);
  const type = part(s, /^abbrev pub plain : .+ → Option (Answer|Val)$/m);
  const headType = part(s, new RegExp("pub "+id+" : ℕ → (.+) → Option "+type));
  const params = part(s, /^abbrev pub plain : ℕ → (.+) → Option \w+$/m);
  const vs = part(s, /^plain f (.+?) =/m);
  const env = part(s, /^pub measured : \(f : ℕ\) (.+) \(z : \w+\)/m);
  const names = part(s, /^measured f (.+) z eq =/m);
  const window = s.includes("from unknown.LotWindow use");
  // A window already entails a bound. Other layouts do not, so give
  // a distinct conditional theorem whenever a template asks for one.
  if (range) {
    check(type === "Val" && vs === "arg0" && !window && heads.length === 1 &&
      /^Post w g out s = s ≡ got_back_in image w g out$/m.test(s), "Need a unary word method returning a value");
  }
  const bound = range ? " → arg0 < 2 ^ 64" : window ? " → len xs0 < 2 ^ 62" : rank.length ? " → len xs0 < 2 ^ 63" : "";
  const guarded = !!bound && !window;
  const claim = range ? "interval" : guarded ? "when_small" : "whole";
  const visits = (f: string) => rank.extra ? "(suc (suc "+f+"))" : "(suc "+f+")";
  const budget = visits(rank.start);
  const out = part(s, /^pub measured .+\n +→ plain f .+ ≡ some z → (.+)$/m)
    .replace("moves f ", "moves "+budget+" ");
  const inputs = s.split("\n").filter(l => l.startsWith("from "));
  inputs.push("from Prim.Native.Nat use suc, zero, ℕ, ◌+◌, ◌-◌, ◌/◌, ◌<◌, ◌≤◌, ◌^◌, ◌%◌",
    "from std.Bool use Bool, cond, true, false", "from native.Nat use pow-suc");
  if (window) inputs.push("from unknown.Windows use capacity");
  if (rank.written) inputs.push("from unknown.Arrays use same_size");
  inputs.push("from native.Bits use bit_and-le_right, bit_and-le_left");
  const ctors = [...s.matchAll(/^  (\w+) : .*→ Answer$/gm)].map(m => m[1]);
  inputs.push("from unknown."+mod+" use "+["plain", "moves", "measured", "Post", "Answer", ...ctors, ...heads.map(h => h.id)].join(", "));

  // The exit and every explicit exception are leaves. Retain the equation
  // for each test so unreachable back edges can be discharged at zero.
  const premises = rank.facts.map((_,i) => "h"+i);
  function proof(t: Tree, mode: "entry" | "base" | "step", guards: string[] = []): string {
    const rec = (child: Term) => proof(group(child), mode, [...guards, "test"+guards.length]);
    const remaining = mode === "entry" ? budget : mode === "base" ? (rank.extra ? "1" : "0") : visits("f");
    const subst = (a: Term) => show(a).replace(/\bf\b/g, remaining);
    if (t[0] === "some" && t.length === 2) {
      if (!range) return "("+show(t[1]!)+", refl)";
      const ret = group(t[1]!);
      check(ret[0] === "i" && ret.length === 2, "Need a returned Int64");
      return "("+show(ret[1]!)+", refl, omega, omega)";
    }
    if (t[0] === "cond" && t.length === 4) {
      const pad = "\n"+"  ".repeat(2+guards.length), binder = "(λ test"+guards.length+". ";
      return "(branch "+show(t[1]!)+" "+subst(t[2]!)+" "+subst(t[3]!) +
        pad+binder+rec(t[2]!)+")"+pad+binder+rec(t[3]!)+"))";
    }
    check(t[1] === "f" && heads.some(h => h.id === t[0]), "Unsupported leaf "+text(t));
    if (t[0] !== id) {
      const h = heads.find(h => h.id === t[0])!;
      const bindings = new Map(h.args.split(" ").map((v,i) => [v,t[2+i]!]));
      const sub = (v: Term): Term => Array.isArray(v) ? v.map(sub) : bindings.get(v) ?? v;
      return "("+show(sub(h.body[1]!))+", refl)";
    }
    if (mode === "base") return "absurd grind";
    let facts = mode === "step" && rank.bits ? "(grind (pow-suc 2 f))" : "grind";
    const mask = t.slice(2).find(a => Array.isArray(a) && a[0] === "bit_and");
    if (mode === "step" && Array.isArray(mask) && !rank.bits) {
      const operands = text(mask.slice(1));
      facts = "(grind (bit_and-le_right "+operands+", bit_and-le_left "+operands+"))";
    }
    if (mode === "step" && rank.written) {
      const edit = group(t[rank.written]!);
      check(edit[0] === "set" && edit.length === 4, "Need a length-preserving store");
      facts = "(grind (same_size "+text(edit.slice(1))+"))";
    }
    return "(loop "+(mode === "entry" ? rank.start : "f")+" "+text(t.slice(2))+" "+rank.facts.map(() => facts).join(" ")+")";
  }

  const bind = args+" "+premises.join(" ");
  const result = (o: string) => range
    ? `(r : ℕ) × (${o} ≡ some (i r)) × (${range.lo} ≤ r) × (r ≤ ${range.hi})`
    : `(z : ${type}) × (${o} ≡ some z)`;
  const post = range ? out.replace(") z (moved", ") (i r) (moved") : out;
  const vars = range ? "r, e, lo, hi" : "z, e";
  const val = range ? "(i r)" : "z";
  let top = "";
  if (type === "Val" && s.includes("pub tracks :")) {
    inputs.push("from julia.State use returned", "from unknown.Common use Ends",
      "from unknown."+mod+" use launched, tracks");
    top = `
pub top : ${params}${bound} → ${result("plain "+budget+" "+vs)} × Ends (launched ${vs}) (returned ${val})
top ${vs}${bound ? " size" : ""} =
  let (${vars}) = total ${vs}${bound ? " size" : ""} in
  (${vars}, (tracks ${vs} ${budget}).0 ${val} e)
`;
  }
  const proofBody = `abbrev pub Total : Option ${type} → Type 0
Total o = ${result("o")}

branch : (b : Bool) (l r : Option ${type}) → (b ≡ true → Total l) → (b ≡ false → Total r) → Total (cond b l r)
branch true l r p q = p refl
branch false l r p q = q refl

loop : (f : ℕ) ${headType} → ${rank.facts.join(" → ")} → Total (${id} ${visits("f")} ${args})
loop zero ${bind} =
  ${proof(body, "base")}
loop (suc f) ${bind} =
  ${proof(body, "step")}

pub total : ${params}${bound} → Total (plain ${budget} ${vs})
total ${vs}${bound ? " size" : ""} =
  ${proof(entry, "entry")}

pub ${claim} : ${env}${guarded ? bound : ""} → ${result("plain "+budget+" "+vs)} × ${post}
${claim} ${names}${guarded ? " size" : ""} =
  let (${vars}) = total ${vs}${window ? " (omega (capacity a xs0, initial_a.1))" : guarded ? " size" : ""} in
  (${vars}, measured ${budget} ${names} ${val} e)
${top}`;
  const code = "-- Generated from the loop test and its back edges.\n"+imports(inputs, proofBody)+"\n\n"+proofBody;
  return { code, rank: rank.kind, budget, claim };
}

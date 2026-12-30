// Emit one finite decision tree and proof obligations from the same
// analysis as the native emitter. Only kernel-checked output is accepted.
import { analyse } from "./native/compile";

const operations: Record<string, string> = {
  "+": "i.add", "-": "i.sub", "*": "i.mul", "<": "i.less", "==": "eqb",
  "&": "i.band", "|": "i.bor", "%": "i.rem", div: "i.quot",
  "<<": "i.shl", ">>": "i.sshr", ">>>": "i.ushr",
};

function expression(op: string, a: string, b: string, flags = false) {
  if (flags) return `(eqb (cond ${a} 1 0) (cond ${b} 1 0))`;
  if (op === ">") return `(i.less ${b} ${a})`;
  if (!Object.hasOwn(operations, op)) throw Error("no word operation for " + op);
  return `(${operations[op]} ${a} ${b})`;
}

// Audit the word expressions independently of any loop. Record the
// actual route from Main, including the Julia source site of >.
// Partial operations also need the two arms in Primitive.antt.
export function primitiveRows() {
  const lines = [`from RattleGenerated.Prelude use ThisTarget
mod Words ⦃this_target : ThisTarget⦄ where
from Prim.Native.Nat use ℕ
from std.Bool use Bool, cond, true, false
from native.Bool use eqb
from std.List use List, [], ◌∷◌
from std.Path use ◌≡◌, refl
from text.TextBytes use bytes
from Rattle.ir.specs use main, literal
from Rattle.base.specs use Value, Outcome, int, bool, ok, thrown, divide_error
from Rattle.eval.specs.EvalIr use finished
from Rattle.Call use observe, direct, source
from Rattle.Reduce use compute
from Rattle.Image use image
use Rattle.base.specs.Int64 as i
use Rattle.eval.specs.Builtins as b

abbrev fold : ℕ → List Value → Outcome → Outcome
fold op vs r = elim (b.fill op vs r) [ | ok v ↦ ok v | thrown err ↦ thrown err ]

abbrev result : Bool → ℕ → Outcome
result err z = cond err (thrown divide_error) (ok (int z))

unfoldCall : (op : ℕ) (vs : List Value) (err : Bool) (z : ℕ) →
  fold op vs (result err z) ≡ result err z
unfoldCall op vs true z = refl
unfoldCall op vs false z = refl
`];
  for (const [name, op, id] of [
    ["add", "+", 1], ["sub", "-", 2], ["mul", "*", 3], ["band", "&", 9],
    ["bor", "|", 10], ["equal", "==", 15], ["flags", "==", 15],
    ["less", "<", 16], ["greater", ">", 0],
    ["shl", "<<", 12], ["sshr", ">>", 13], ["ushr", ">>>", 14],
  ] as const) {
    const flags = name === "flags";
    const type = flags ? "Bool" : "ℕ";
    const tag = flags ? "bool" : "int";
    const result = id === 15 || id === 16 || !id ? "bool" : "int";
    const route = id ? "direct " + id : "source 127 128 1152921504606863086";
    lines.push(`pub ${name} : (x y : ${type}) →
  observe image main (bytes "${op}") [ literal (${tag} x), literal (${tag} y) ] ≡
    (${route}, (0, 0, []), finished (ok (${result} ${expression(op, "x", "y", flags)})))
unfolding compute
${name} x y = refl
`);
  }
  for (const [op, name] of [["div", "div"], ["%", "remainder"]] as const)
    lines.push(`pub ${name} : (x y : ℕ) → b.call (bytes "${op}") [ int x, int y ] ≡ i.${name} x y
unfolding compute
${name} x y = unfoldCall ${op === "%" ? 5 : 4} [ int x, int y ]
  ${op === "%" ? "(eqb y 0)" : "(i.no_quotient x y)"} ${expression(op, "x", "y")}
`);
  return lines.join("\n");
}

type Test = { expr: string; yes: boolean; pc: number; flag: number; offset: number; moves: number;
  partial?: { a: string; b: string; op: string; value: string; outcome: string } };
type Leaf = { id: number; tests: Test[]; next: string; pcs: number[]; steps: number; fuel: number };
const range = (n: number) => Array.from({length: n}, (_, i) => i + 1);
const record = (fields: string[]) => "record { " + fields.join("; ") + " }";

export function certify(name: string, text: string) {
  const { head, live, routes } = analyse(text);
  const keys = [...live.keys()].sort((a, b) => a - b);
  const bool = (j: number) => live.get(j)!.kind === "Bool";
  const code = ["", ...text.trimEnd().split("\n")];
  const slots = Math.max(...[...text.matchAll(/_(\d+)/g)].map(m => +m[1]!));
  const old = range(slots).filter(j => j > 1 && !live.has(j));
  const values = range(code.length - 1);
  const stale = [...old.map(j => "s" + j), ...values.map(j => "v" + j)];
  const warm = routes.some(r => r.steps > r.fuel);
  const leaves: Leaf[] = routes.map(({ code: body, steps, fuel, need, pcs, output }, id) => {
    if (need !== fuel) throw Error("call needs extra fuel");
    const vars = new Map(keys.map(j => ["in" + j, "x.a" + j]));
    const tests: Test[] = [];
    function word(name: string) {
      if (name === "false" || name === "true") return name;
      if (name.endsWith("u64")) return String(BigInt(name.slice(0, -3)));
      const value = vars.get(name);
      if (!value) throw Error("unknown word " + name);
      return value;
    }
    let nested = 0;
    for (const [offset, s] of body.entries()) {
      if (s.op) {
        const a = word(s.left!), b = word(s.right!);
        const expr = expression(s.op, a, b, s.boolEq);
        if (s.op === ">") nested += 5;
        vars.set("v" + s.pc, expr);
        if (s.op === "%" || s.op === "div") {
          const rem = s.op === "%";
          tests.push({
            expr: rem ? `(eqb ${b} 0)` : `(i.no_quotient ${a} ${b})`, yes: false,
            pc: s.pc, flag: s.pc, offset: offset + 1, moves: offset + 1 + nested,
            partial: { a, b, op: s.op, value: expr, outcome: `(i.${rem ? "remainder" : "div"} ${a} ${b})` },
          });
        }
      }
      if (s.test) {
        const flag = /if not %(\d+)$/.exec(code[s.pc]!);
        if (!flag) throw Error("branch needs a saved condition");
        tests.push({ expr: word(s.test), yes: s.yes!, pc: s.pc,
          flag: +flag[1]!, offset, moves: offset + nested });
      }
    }
    const next = record(keys.map(j => "a" + j + " = " + word((output.get(j) ?? live.get(j))!.name)));
    return { id, tests, next, steps, fuel, pcs };
  });
  const lines: string[] = [];
  const put = (s = "") => lines.push(s);
  const tags = leaves.map(l => "p" + l.id);
  put(`from RattleGenerated.Prelude use ThisTarget
mod ${name} ⦃this_target : ThisTarget⦄ where

from Prim.Native.Nat use ℕ, suc
from std.Bool use Bool, true, false, cond
from native.Bool use eqb
from std.List use [], ◌∷◌, List
from std.Option use Option, some, none
from std.Path use ◌≡◌, refl
from native.List use get_or
from Rattle.base.specs use Value, int, bool
from Rattle.Rule use clean, Context, Segment, checked, compose
from Rattle.Frame use advance, pay, cost
from Rattle.Engine use decide, Decision, take, leave, Certified, Result, Ends
from Rattle.Compiler use compile, Static, World, Guarantees, accepted
from Rattle.Replay use Covers, Independent
from Rattle.Primitive use primitive, remOK, divOK, failed, remError, divError
from text.TextBytes use bytes
from Rattle.${name}Source use address, first, body, bs, installed, call, fetched
from Rattle.eval.specs.Store use with_bodies
from Rattle.eval.specs.Lemmas.Machine use above
from Rattle.xir.specs use XCode
from Rattle.Reduce use compute
use Rattle.eval.specs.EvalIr as e
use Rattle.base.specs.Int64 as i

pub data Tag : Type 0 where`);
  for (const t of tags) put("  " + t + " : Tag");
  put("\npub record X : Type 0 where");
  for (const j of keys) put("  pub a" + j + " : " + (bool(j) ? "Bool" : "ℕ"));
  put("\npub record Old : Type 0 where");
  for (const k of stale) put("  pub " + k + " : Option Value");
  if (warm) put("  pub warm : Bool");
  put("\nabbrev blank : Old\nblank = " + record([...stale.map(k => k + " = none"), ...(warm ? ["warm = false"] : [])]));
  const input = ["get_or m.frame.slots 0 none", ...range(slots).slice(1).map(j =>
    live.has(j) ? `some (${bool(j) ? "bool" : "int"} x.a${j})` : "o.s" + j)];
  put(`
abbrev pub site : ℕ → XCode → Context
site d ci = record { room = suc d; top = ci; bodies = bs }

abbrev cold : X → Old → ℕ → e.State
cold x o f =
  let m = first 0 in
  let fr = record m.frame {
    slots = [ ${input.join(", ")} ];
    values = [ ${values.map(j => "o.v" + j).join(", ")} ] } in
  record { code = address; pc = ${head}; m = e.with_frame fr m; fuel = f; callers = []; pending = none }`);
  if (warm) {
    const x0 = record(keys.map(j => "a" + j + " = " + (bool(j) ? "false" : "0")));
    put(`
abbrev pub start : X → Old → Bool → ℕ → e.State
start x o false f = cold x o f
start x o true f =
  let m = cold x o f in
  let u = advance (site 0 body) ${leaves[0]!.tests[0]!.moves} (cold (${x0}) blank 512) in
  record m { m = e.with_process u.m.process m.m }`);
  }
  put(`
abbrev pub head : X → Old → ℕ → e.State
head x o f = ${warm ? "start x o o.warm f" : "cold x o f"}

-- Check the link back to a caller and the setup code, including any
-- pre-header SSA cells and the saved return frame.
abbrev pub caller : ℕ → ℕ → e.State
caller n f = e.start_at 1 (pay ${head + 1} f) (e.entry (call n) (with_bodies none installed))

abbrev pub saved : ℕ → ℕ → List e.Suspended
saved n f = [ e.suspend 0 2 (pay ${head - 1} f) (fetched n) (e.to_ssa 2) ]

abbrev setup : ℕ → e.Frame
setup n = (advance (site 1 (call n)) ${head + 1} (caller n 512)).m.frame

abbrev pub locals : ℕ → X
locals n = ${record(keys.map(j => `a${j} = elim (get_or (setup n).slots ${j - 1} none) [ | some (${bool(j) ? "bool" : "int"} v) ↦ v | other ↦ ${bool(j) ? "false" : "0"} ]`))}

abbrev pub initial : ℕ → Old
initial n = ${record([...old.map(j => `s${j} = get_or (setup n).slots ${j - 1} none`), ...values.map(j => `v${j} = get_or (setup n).values ${j - 1} none`), ...(warm ? ["warm = false"] : [])])}

pub entry : (d n f : ℕ) → Segment (site (suc d) (call n)) ${head + 1} (caller n f)
  (above (saved n f) (head (locals n) (initial n) f))
unfolding compute
entry d n f S fa s = checked (site (suc d) (call n)) fa ${head + 1} (caller n f) s
  (above (saved n f) (head (locals n) (initial n) f)) s refl

abbrev branch : ℕ → ℕ → e.State → Bool → e.State
branch k pc st b =
  let u = advance (site 0 body) k st in
  record u { m = e.put_value pc (bool b) u.m }

abbrev pub same : Tag → Tag → Bool`);
  for (const t of tags) for (const u of tags) put(`same ${t} ${u} = ${t === u}`);
  put("\nself : (p : Tag) → same p p ≡ true");
  for (const t of tags) put(`self ${t} = refl`);
  put("\nsound : (p q : Tag) → same p q ≡ true → p ≡ q");
  for (const t of tags) for (const u of tags) put(`sound ${t} ${u} h = ${t === u ? "refl" : "absurd (grind (h))"}`);
  // Split exactly where evaluation would block on a symbolic branch.
  // Frame.advance proposes the intermediate frame. checked below must
  // establish each segment against turn, for every external binding.
  const wpar = warm ? "Bool → " : "";
  function point(l: Leaf, j: number, o: string, w: string, f: string, b?: string) {
    const t = l.tests[j];
    if (!t) return warm ? `(start x ${o} ${w} ${f})` : `(head x ${o} ${f})`;
    return `(test${l.id}b${j} x ${o} ${warm ? w + " " : ""}${f} ${b ?? t.yes})`;
  }
  for (const l of leaves) {
    put(`\nabbrev next${l.id} : X → X\nnext${l.id} x = ${l.next}`);
    l.tests.forEach((t, j) => {
      const n = t.moves - (l.tests[j - 1]?.moves ?? 0);
      const prev = point(l, j - 1, "o", "w", "512");
      if (t.partial) {
        const g = l.fuel - t.offset;
        const before = `before${l.id}b${j}`;
        put(`
abbrev ${before} : X → Old → ${wpar}ℕ → e.State
${before} x o ${warm ? "w " : ""}f = record (advance (site 0 body) ${n - 1} ${prev}) { fuel = pay ${g + 1} f }

abbrev test${l.id}b${j} : X → Old → ${wpar}ℕ → Bool → e.State
test${l.id}b${j} x o ${warm ? "w " : ""}f b =
  let u = ${before} x o ${warm ? "w " : ""}f in
  record u { m = e.put_value ${t.pc} (int ${t.partial.value}) u.m; pc = ${t.pc + 1}; fuel = pay ${g} f }`);
        return;
      }
      put(`
abbrev test${l.id}b${j} : X → Old → ${wpar}ℕ → Bool → e.State
test${l.id}b${j} x o ${warm ? "w " : ""}f b = record (branch ${n} ${t.flag} ${prev} b) { fuel = pay ${l.fuel - t.offset} f }`);
    });
    const last = point(l, l.tests.length - 1, "blank", "false", "512");
    put(`
abbrev play${l.id} : X → e.Frame
play${l.id} x = (advance (site 0 body) ${l.steps - (l.tests.at(-1)?.moves ?? 0)} ${last}).m.frame`);
  }
  put("\nabbrev pub paint : Tag → X → Old → Old");
  for (const l of leaves) {
    const fields: string[] = [];
    for (const pc of l.pcs) {
      const line = code[pc]!;
      const m = /^(?:newvar )?_(\d+)(?: = |$)/.exec(line);
      if (line.startsWith("newvar ") || /^_\d+ = /.test(line)) {
        const j = +m![1]!;
        if (old.includes(j)) fields.push(`s${j} = get_or fr.slots ${j - 1} none`);
      } else if (!line.startsWith("goto ")) fields.push(`v${pc} = get_or fr.values ${pc - 1} none`);
    }
    if (warm && l.steps > l.fuel) fields.push("warm = true");
    put(`paint p${l.id} x o = let fr = play${l.id} x in record o { ${[...new Set(fields)].join("; ")} }`);
  }
  put("\ncovers : Covers paint");
  for (const p of tags) put(`covers ${p} x y o = refl`);
  put("\nindep : Independent paint");
  for (const p of tags) for (const q of tags) put(`indep ${p} ${q} x y o = refl`);
  const site = "(site d ci)";
  const st = (l: Leaf, j: number, w: string, b?: string) =>
    point(l, j, "o", w, j < 0 ? `(pay ${l.fuel} f)` : "f", b);
  const choice = (l: Leaf) =>
    `(take (record { tag = p${l.id}; next = next${l.id} x; fuel = ${l.fuel}; steps = ${l.steps} }))`;
  function chain(l: Leaf, end: string, total: number, n: number, last: string, j = 0): string {
    if (j === n) return last;
    const t = l.tests[j]!;
    const count = t.moves - (l.tests[j - 1]?.moves ?? 0);
    const part = `(part${l.id}b${j} d ci x o ${warm ? "o.warm " : ""}f)`;
    const proof = t.partial ? `(${part} h${j})` :
      `(decide ${site} ${count} ${st(l, j - 1, "o.warm")} (λ b. ${st(l, j, "o.warm", "b")}) ${t.expr} ${t.yes} h${j} ${part})`;
    return `(compose ${site} ${count} ${total - t.moves} ${st(l, j - 1, "o.warm")} ${st(l, j, "o.warm")} ${end}
    ${proof} ${chain(l, end, total, n, last, j + 1)})`;
  }
  for (const l of leaves) {
    const end = `(head (next${l.id} x) (paint p${l.id} x o) f)`;
    const n = l.tests.length;
    const count = (j: number) => (l.tests[j]?.moves ?? l.steps) - (l.tests[j - 1]?.moves ?? 0);
    for (let j = 0; j <= n; j++) {
      const name = `part${l.id}b${j}`;
      const start = (w: string) => st(l, j - 1, w);
      const finish = (w: string) => j === n ? end : st(l, j, w, l.tests[j]!.expr);
      const t = l.tests[j];
      if (t?.partial) {
        const { a, b, op, value, outcome } = t.partial;
        const k = count(j) - 1;
        put(`
${name} : (d : ℕ) (ci : XCode) (x : X) (o : Old) ${warm ? "(w : Bool) " : ""}(f : ℕ) → ${t.expr} ≡ false →
  Segment ${site} ${count(j)} ${start("w")} ${finish("w")}
unfolding compute`);
        for (const w of warm ? ["false", "true"] : [""]) {
          const u = `(before${l.id}b${j} x o ${w} f)`;
          put(`${name} d ci x o ${w} f h =
  compose ${site} ${k} 1 ${start(w)} ${u} ${finish(w)}
    (λ S fa s. checked ${site} fa ${k} ${start(w)} s ${u} s refl)
    (primitive ${site} (bytes "${op === "%" ? "rem" : op}") [ int ${a}, int ${b} ] ${u} ${finish(w)} (pay ${l.fuel - t.offset} f)
      ${outcome} (int ${value}) (${op === "%" ? "remOK" : "divOK"} ${a} ${b} h) refl refl
      (λ S fa s. refl) (λ S fa s. refl))`);
        }
        continue;
      }
      put(`
${name} : (d : ℕ) (ci : XCode) (x : X) (o : Old) ${warm ? "(w : Bool) " : ""}(f : ℕ) →
  Segment ${site} ${count(j)} ${start("w")} ${finish("w")}
unfolding compute`);
      for (const w of warm ? ["false", "true"] : [""]) {
        put(`${name} d ci x o ${w} f S fa s = checked ${site} fa ${count(j)} ${start(w)} s ${finish(w)} s refl`);
      }
    }
    const tail = `(part${l.id}b${n} d ci x o ${warm ? "o.warm " : ""}f)`;
    put(`
path${l.id} : (d : ℕ) (ci : XCode) (x : X) →
  ${l.tests.map(t => `${t.expr} ≡ ${t.yes} → `).join("")}Certified ${site} head paint x ${choice(l)}
path${l.id} d ci x ${l.tests.map((_, j) => "h" + j).join(" ")} =
  (omega, omega, λ o f. rw (cost ${l.fuel} f) ${chain(l, end, l.steps, n, tail)})`);
  }
  function tree(ls: Leaf[], j: number): { value: string; proof: string } {
    const l = ls[0]!;
    const t = l.tests[j];
    if (!t) {
      if (ls.length !== 1) throw Error("ambiguous path");
      return { value: choice(l), proof: `(path${l.id} d ci x ${l.tests.map((_, k) => "h" + k).join(" ")})` };
    }
    if (!ls.every(item => item.tests[j]?.expr === t.expr && item.tests[j]?.pc === t.pc))
      throw Error("inconsistent path prefix");
    const side = (yes: boolean) => {
      const part = ls.filter(item => item.tests[j]!.yes === yes);
      if (part.length) return tree(part, j + 1);
      const pc = t.partial ? t.pc : yes ? t.pc + 1 : Number(code[t.pc]!.split("#")[1]!.split(" ")[0]);
      // Reach the advertised successor and check the path to a return.
      // A failing division reaches the operation itself and throws.
      const label = `out${l.id}b${j}`;
      const exit = `(leave (${record(["pc = " + pc, "error = " + !!t.partial])}))`;
      const suffix = t.partial ? 0 : code.findIndex((s, i) => i >= pc && s.startsWith("return ")) - pc;
      if (suffix < 0) throw Error("missing return after exit");
      const proof = t.partial ? `(failed ${site} (bytes "${t.partial.op === "%" ? "rem" : "div"}")
        [ int ${t.partial.a}, int ${t.partial.b} ] u (pay ${l.fuel - t.offset} f)
        ${t.partial.outcome} (${t.partial.op === "%" ? "remError" : "divError"} ${t.partial.a} ${t.partial.b} err)
        (λ S fa s. refl) (λ S fa s. refl))` : "(λ S fa s. refl)";
      const path = { ...l, tests: [...l.tests.slice(0, j), { ...t, yes }] };
      const k = t.partial ? j : j + 1;
      const moves = t.moves + (t.partial ? -1 : 1);
      const count = moves - (l.tests[k - 1]?.moves ?? 0);
      const start = (w: string) => st(path, k - 1, w);
      put(`
${label}end : (d : ℕ) (ci : XCode) (x : X) (o : Old) ${warm ? "(w : Bool) " : ""}(f : ℕ) →
  ${t.partial ? t.expr + " ≡ true → " : ""}(u : e.State) × (u.pc ≡ ${pc}) ×
    Segment ${site} ${count} ${start("w")} u × Ends ${site} ${!!t.partial} u
unfolding compute`);
      for (const w of warm ? ["false", "true"] : [""]) {
        put(`${label}end d ci x o ${w} f${t.partial ? " err" : ""} =
  let u = advance (site 0 body) ${count} ${start(w)} in
  let v = advance (site 0 body) ${suffix} u in
  (u, refl, (λ S fa s. checked ${site} fa ${count} ${start(w)} s u s refl),
    (${suffix}, v, (λ S fa s. checked ${site} fa ${suffix} u s v s refl), ${proof}))`);
      }
      const params = path.tests.map((_, i) => "h" + i).join(" ");
      put(`
${label} : (d : ℕ) (ci : XCode) (x : X) →
  ${path.tests.map(p => `${p.expr} ≡ ${p.yes} → `).join("")}Certified ${site} head paint x ${exit}
${label} d ci x ${params} =
  (${l.fuel}, ${moves}, λ o f.
    let r = ${label}end d ci x o ${warm ? "o.warm " : ""}f${t.partial ? " h" + j : ""} in
    (r.0, r.1, rw (cost ${l.fuel} f) ${chain(path, "r.0", moves, k, "r.2")}, r.3))`);
      return { value: exit, proof: `(${label} d ci x ${params})` };
    };
    const a = side(true), b = side(false);
    return { value: `(cond ${t.expr} ${a.value} ${b.value})`,
      proof: `(select d ci x ${t.expr} ${a.value} ${b.value}
    (λ h${j}. ${a.proof}) (λ h${j}. ${b.proof}))` };
  }
  const decision = tree(leaves, 0);
  put(`
abbrev pub step : X → Decision Tag X
step x = ${decision.value}

select : (d : ℕ) (ci : XCode) (x : X) (b : Bool) (l r : Decision Tag X) →
  (b ≡ true → Certified ${site} head paint x l) →
  (b ≡ false → Certified ${site} head paint x r) →
  Certified ${site} head paint x (cond b l r)
select d ci x true l r left right = left refl
select d ci x false l r left right = right refl

pub one : (d : ℕ) (ci : XCode) (x : X) → Certified ${site} head paint x (step x)
one d ci x = ${decision.proof}

abbrev pub compiled : ℕ → X → ℕ → ℕ → Result Tag X
compiled k x f b = compile same step paint k x f b

${warm ? `clear : (x : X) (o : Old) (w : Bool) (f : ℕ) → clean (start x o w f) ≡ true
unfolding compute
clear x o true f = refl
clear x o false f = refl` : ""}
ready : (x : X) (o : Old) (f : ℕ) → clean (head x o f) ≡ true
unfolding compute
ready x o f = ${warm ? "clear x o o.warm f" : "refl"}

pub laws : Static same step paint
laws = (sound, covers, indep, self)

pub link : (d : ℕ) (ci : XCode) → World same step paint (site d ci) head
link d ci = (ready, one d ci)

pub theorem : (d : ℕ) (ci : XCode) (cs : List e.Suspended) (x : X) (o : Old) (k f b : ℕ) →
  Guarantees same step paint (site d ci) head cs x o k f b (compiled k x f b)
theorem d ci cs x o k f b =
  accepted same step paint (site d ci) head laws (link d ci) cs x o k f b
`);
  return lines.join("\n");
}

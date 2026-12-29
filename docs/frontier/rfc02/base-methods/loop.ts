// Infer a countdown and an accumulator law from the actual lowered code.
// The normal forms and interpolation are guesses. Every path, including
// a partial turn, must check against the evaluator in the generated proof.
export function program(text: string) {
  const name = /^function ([a-zA-Z_]\w*)\(\w+\)/.exec(text)?.[1];
  if (!name || /[^\x20-\x7E\n]|["\\]/.test(text)) throw Error("Expected a plain unary function");
  return `from RattleGenerated.Prelude use ThisTarget
mod Program ⦃this_target : ThisTarget⦄ where

from Prim.Native.Nat use ℕ
from std.List use List
from text.TextBytes use bytes

abbrev pub source : List ℕ
source = bytes "${text.replaceAll("\n", "\\n")}"

abbrev pub name : List ℕ
name = bytes "${name}"
`;
}

// One conditional exit and one unconditional back edge. Count executed
// statements, including the final test and the return after the loop.
export function layout(body: string) {
  const code = body.replaceAll(/Rattle\.(?:x?ir|base)\.specs\./g, "").split("julia (").slice(1);
  const jumps = code.flatMap((s, i) => s.startsWith("goto") ? [i + 1] : []);
  const [branch, back] = jumps;
  if (jumps.length !== 2 || !branch || !back || !code.at(-1)?.startsWith("ret ")) {
    throw Error("Expected a single loop with one exit");
  }
  const cond = /^gotoifnot \(ssa (\d+)\) (\d+)\)/.exec(code[branch - 1]!);
  const target = /^goto (\d+)\)/.exec(code[back - 1]!);
  const pc = Number(target?.[1]), flag = Number(cond?.[1]), exit = Number(cond?.[2]);
  if (!(pc > 1 && pc <= flag && flag < branch && back + 1 === exit && exit <= code.length)) {
    throw Error("Expected a test at the head and a jump back to it");
  }
  return { count: code.length, pc, flag, branch, prologue: pc - 1, guard: branch - pc,
    turn: back - pc + 1, leave: branch - pc + 1 + code.length - exit + 1 };
}
type Layout = ReturnType<typeof layout>;

export function spine(p: Layout) {
  const stale = Array.from({ length: p.count }, (_, i) => "o " + (i + 1));
  let path = "m";
  for (let pc = p.pc; pc < p.branch; pc++) path = "(step " + pc + " " + path + ")";
  const probes = Array.from({ length: p.leave - p.guard + 1 }, (_, i) => "miss " + (p.guard + i));
  return `from RattleGenerated.Prelude use ThisTarget
mod Spine ⦃this_target : ThisTarget⦄ where

from Prim.Native.Nat use ℕ, zero, suc, ◌+◌, ◌%◌, ◌*◌, ◌-◌
from std.List use [], ◌∷◌
from native.List use get_or, length
from Rattle.eval.specs.Store use defs_of
from Rattle.eval.specs.Process use Defs, Process
from std.Option use some, none
from std.Bool use Bool, true
from Rattle.base.specs use int, bool
from Rattle.LoopSource use Old, first, frame, run, blank, bs, body, installed
use Rattle.eval.specs.EvalIr as e

-- Slot 1 is the function, 2 the counter, 3 the accumulator and 4 the
-- loop expression's value. Generalize all old statement values.
abbrev pub initial : ℕ → ℕ → Old → e.Machine
initial n t o = record { frame = record {
  slots = [ get_or (e.Frame.slots (frame 0)) 0 none, some (int n), some (int t), o 0 ];
  values = [ ${stale.join(", ")} ];
  statics = []; handlers = []; excs = []; at = e.Frame.at (frame 0) };
  process = e.Machine.process (first 0) }

-- Reconstruct only the straight path to the branch. A nested call
-- has its own copy of the remaining budget. Give it enough here and
-- let the test lemma check this frame against the actual run.
abbrev step : ℕ → e.Machine → e.Machine
step j m = elim (e.stmt_at body j) [
  | none ↦ m
  | some st ↦
    let r = e.runner e.refusing bs (e.depth - 1) ${p.leave} in
    let ms : e.Machine × Unit {0} = (m, tt) in
    (e.step_with e.refusing r bs body j st ms).1.0 ]

-- A method lookup can intern an argument type on the first test.
-- Guess the stable store by running this test once. The first path
-- must reach the same result from the actual, unmodified store.
abbrev pub guard : e.Machine → e.Machine
guard m = ${path}

abbrev pub ready : ℕ → ℕ → Old → e.Machine
ready n t o = e.with_process (e.Machine.process (guard (initial 1 0 blank))) (initial n t o)

abbrev pub count : Process → ℕ
count p = length (Defs.store (defs_of p))

abbrev pub size : e.Machine → ℕ
size m = count (e.Machine.process m)

-- Inspect the instruction that supplies the Boolean. A positive
-- address identifies the body entered at this call.
abbrev pub atTest : ℕ → ℕ → Old → ℕ
atTest n t o =
  let m = (run ${p.flag - p.pc} ${p.pc} (initial n t o)).1 in
  elim (e.stmt_at body ${p.flag}) [
    | none ↦ 0
    | some st ↦ elim (e.s_step bs body ${p.flag} st m).0 [
      | Rattle.facts.specs.Lemmas.State.done (e.s_call k fr dst) ↦ k
      | other ↦ 0 ] ]

abbrev pub head : ℕ → ℕ → ℕ → Old → e.Result
head f n t o = e.out_of_calls (run f ${p.pc} (ready n t o)).0

-- Probe a taken path. How much extra fuel until the test returns?
abbrev miss : ℕ → ℕ
miss f = elim (get_or (e.Frame.values (e.Machine.frame (run f ${p.pc} (ready 1 0 blank)).1)) ${p.flag - 1} none) [
  | some (bool b) ↦ 0 | other ↦ 1 ]

-- Abstract the test result only at the branch. The test lemma restores
-- the actual Boolean before splitting the two paths.
abbrev pub tested : ℕ → ℕ → Old → Bool → e.Machine
tested n t o c = e.put_value ${p.flag} (bool c) (guard (ready n t o))

abbrev pub gate : ℕ → ℕ → ℕ → Old → Bool → e.Result
gate f n t o c = e.out_of_calls (run f ${p.branch} (tested n t o c)).0

abbrev pub trajectory : ℕ → ℕ → Old → e.Frame
trajectory n t o = e.Machine.frame (run ${p.turn - p.guard} ${p.branch} (tested n t o true)).1

abbrev pub past : ℕ → ℕ → Old → Old
past n t o zero = get_or (e.Frame.slots (trajectory n t o)) 3 none
past n t o (suc j) = get_or (e.Frame.values (trajectory n t o)) j none

abbrev slot : ℕ → ℕ → ℕ → Old → ℕ
slot j n t o = elim (get_or (e.Frame.slots (trajectory n t o)) j none) [
  | some (int v) ↦ v | other ↦ 0 ]

-- Ask for the two symbolic updates as well as the increments at 1, 2 and 3.
abbrev pub changes : ℕ → ℕ → Old → ℕ × ℕ × ℕ × ℕ × ℕ × ℕ × ℕ × ℕ × ℕ × ℕ
changes n t o = (slot 1 n t o, slot 2 n t o, slot 2 1 0 blank, slot 2 2 0 blank, slot 2 3 0 blank,
  ${probes.join(" + ")}, size (initial 1 0 blank), size (ready 1 0 blank), count installed, atTest n t o)
`;
}

// Interpolate the partial sums through 0,1,... using forward differences.
// At order j add Δ^j F(0) times k(k−1)…(k−j+1)/j!. Keep the polynomial
// over the common denominator j! and render it in Horner form.
function interpolate(increments: bigint[]) {
  let values = [0n];
  for (const d of increments) values.push(values.at(-1)! + d);
  let numerator = [0n], basis = [1n], denominator = 1n;
  for (let j = 0; values.length; j++) {
    const scale = BigInt(j || 1);
    numerator = basis.map((x, i) => scale * (numerator[i] ?? 0n) + values[0]! * x);
    denominator *= scale;
    basis = [...basis, 0n].map((x, i) => (basis[i - 1] ?? 0n) - BigInt(j) * x);
    values = values.slice(1).map((x, i) => x - values[i]!);
  }
  if (numerator.some(c => c < 0n)) throw Error("The proposed polynomial has a negative coefficient");
  function gcd(a: bigint, b: bigint): bigint {
    while (b) [a, b] = [b, a % b];
    return a;
  }
  const factor = numerator.reduce(gcd, denominator);
  const coefficients = numerator.map(c => c / factor);
  denominator /= factor;
  while (coefficients.length > 1 && coefficients.at(-1) === 0n) coefficients.pop();
  let term = coefficients.pop()!.toString();
  for (const c of coefficients.reverse()) {
    term = term === "1" ? "k" : "k * " + (term.includes(" + ") ? "(" + term + ")" : term);
    if (c) term += " + " + c;
  }
  return denominator === 1n ? term : term + " / " + denominator;
}

export function infer(print: string) {
  const m = /\. \(([nt0-9()+%* -]+), ([nt0-9()+%* -]+), (\d+), (\d+), (\d+), (\d+), (\d+), (\d+), (\d+), (\d+)\)\s*$/.exec(print);
  if (!m) throw Error("No pair of arithmetic updates in " + print.slice(0, 180));
  return { counter: m[1]!, acc: m[2]!, lag: Number(m[6]), before: m[7]!, after: m[8]!, installed: m[9]!, address: m[10]!,
    potential: interpolate(m.slice(3, 6).map(BigInt)) };
}

// Write all shorter fuel patterns as well as the complete path. Short
// prefixes reduce without any assumptions until they reach the branch.
function succ(count: number, rest = "f") {
  return "(suc ".repeat(count) + rest + ")".repeat(count);
}

function cases(cost: number, line: (pattern: string, steps: number, full: boolean) => string) {
  return Array.from({ length: cost + 1 }, (_, i) =>
    line(i < cost ? succ(i, "zero") : succ(cost), i, i === cost)).join("\n");
}

export function certificate(p: Layout, g: ReturnType<typeof infer>) {
  const enough = p.guard + g.lag;
  if (enough > Math.min(p.turn, p.leave)) throw Error("No guard result within the shorter path");
  function paths(name: string, cost: number, taken: boolean) {
    const cont = taken ? "head f (counter n) (acc n t) (past n t o)" : "finished (ok (int t))";
    const equations = cases(cost, (pat, i, full) => {
      const lhs = name + " " + pat + " n t o h = ";
      if (i < enough) return lhs + "refl";
      const after = i - p.guard;
      const tail = full ? succ(i - enough) : String(i - enough);
      const left = full ? succ(after) : String(after);
      const last = full ? " ∙ " + (taken ? "turn" : "exit") + " f n t o" : "";
      return lhs.trimEnd() + "\n  test " + tail + " n t o ∙ ap (gate " + left + " n t o) h" + last;
    });
    return `pub ${name} : (f n t : ℕ) (o : Old) → i.less 0 n ≡ ${taken} →
  head f n t o ≡ pay ${cost} f (λ f. ${cont})
unfolding compute
${equations}`;
  }
  const front = 2 + p.prologue;
  return `from RattleGenerated.Prelude use ThisTarget, ◌<◌
mod Turn ⦃this_target : ThisTarget⦄ where

-- Generated from the lowered body and the symbolic frame at its back edge.
from Prim.Native.Nat use ℕ, zero, suc, ◌+◌, ◌-◌, ◌*◌, ◌/◌, ◌%◌
from std.Bool use true, false, cond
from native.Bool use ltb
from std.Path use ◌≡◌, ◌∙◌, ap, refl
from Rattle.base.specs use int, ok
from Rattle.eval.specs.EvalIr use finished, out_of_calls
from Rattle.LoopSource use Old, blank, first, run, invoked, resume, enter, installed
from Rattle.Spine use head, gate, past, initial, ready, guard, size, count, atTest
use Rattle.eval.specs.EvalIr as e
from Rattle.Fuel use pay
from Rattle.Reduce use compute
use Rattle.base.specs.Int64 as i

abbrev pub per : ℕ
per = ${p.turn}

abbrev pub last : ℕ
last = ${p.leave}

abbrev pub prefix : ℕ
prefix = ${front}

abbrev pub extra : ℕ → ℕ
extra g = ${succ(p.prologue - 1, "g")}

abbrev pub counter : ℕ → ℕ
counter n = ${g.counter}

abbrev pub acc : ℕ → ℕ → ℕ
acc n t = ${g.acc}

abbrev pub trips : ℕ → ℕ
trips n = cond (ltb n 9223372036854775808) n 0

abbrev pub potential : ℕ → ℕ
potential k = ${g.potential}

abbrev pub total : ℕ → ℕ → ℕ
total k t = (t + potential k) % i.W

-- Check the guessed invariant and decreasing count on every taken turn.
pub positive : (k n : ℕ) → trips n ≡ suc k → i.less 0 n ≡ true
positive k n h = grind (h)

pub nonpositive : (n : ℕ) → trips n ≡ 0 → i.less 0 n ≡ false
nonpositive n h = grind (h)

pub decrease : (k n : ℕ) → trips n ≡ suc k → trips (counter n) ≡ k
decrease k n h = grind (h)

pub bounded : (n t : ℕ) → acc n t < i.W
bounded n t = grind

pub conserve : (k n t : ℕ) → trips n ≡ suc k → total k (acc n t) ≡ total (suc k) t
conserve k n t h = grind (h)

-- Check the address and the change of store at the actual instruction.
pub lookup : (n t : ℕ) (o : Old) →
  (count installed ≡ ${g.installed}) × (atTest n t o ≡ ${g.address}) ×
  (size (run ${p.flag - p.pc} ${p.pc} (initial n t o)).1 ≡ ${g.before}) ×
  (size (run ${p.flag - p.pc + 1} ${p.pc} (initial n t o)).1 ≡ ${g.after})
unfolding compute
lookup n t o = (refl, refl, refl, refl)

-- The straight path to the branch reaches a stable process.
pub stores : (n t : ℕ) (o : Old) →
  (size (initial n t o) ≡ ${g.before}) × (size (ready n t o) ≡ ${g.after}) ×
  (e.Machine.process (guard (initial n t o)) ≡ e.Machine.process (ready n t o)) ×
  (e.Machine.process (guard (ready n t o)) ≡ e.Machine.process (ready n t o))
unfolding compute
stores n t o = (refl, refl, refl, refl)

-- Check the first guard, including every short budget before the
-- branch. The initial store may have fewer interned types.
pub warm : (f x : ℕ) → out_of_calls (run f ${p.pc} (initial x 0 blank)).0 ≡ head f x 0 blank
unfolding compute
${cases(enough, pat => "warm " + pat + " x = refl")}

pub prologue : (f x : ℕ) → out_of_calls (run ${succ(p.prologue)} 1 (first x)).0 ≡ head f x 0 blank
unfolding compute
prologue f x = warm f x

pub test : (f n t : ℕ) (o : Old) →
  head ${succ(enough)} n t o ≡ gate ${g.lag ? succ(g.lag) : 'f'} n t o (i.less 0 n)
unfolding compute
test f n t o = refl

pub turn : (f n t : ℕ) (o : Old) →
  gate ${succ(p.turn - p.guard)} n t o true ≡ head f (counter n) (acc n t) (past n t o)
unfolding compute
turn f n t o = refl

pub exit : (f n t : ℕ) (o : Old) →
  gate ${succ(p.leave - p.guard)} n t o false ≡ finished (ok (int t))
unfolding compute
exit f n t o = refl

${paths("advance", p.turn, true)}

${paths("leave", p.leave, false)}

pub start : (f x : ℕ) → invoked f x ≡
  pay prefix f (λ g. resume ${succ(p.prologue, "g")} x (head g x 0 blank))
unfolding compute
${cases(front, (pat, _, full) => "start " + pat + " x = " + (full
    ? "enter " + succ(p.prologue) + " x ∙ ap (resume " + succ(p.prologue) + " x) (prologue f x)" : "refl"))}
`;
}

// Restate the result with just the inferred costs, integer formula
// and the actual evaluator call. Check the CLI threshold too.
export function conclusion(p: Layout, g: ReturnType<typeof infer>) {
  const fixed = 2 + p.prologue + p.leave;
  const limit = ((1n << 62n) - BigInt(fixed)) / BigInt(p.turn);
  return `from RattleGenerated.Prelude use ThisTarget, ◌<◌
mod Conclusion ⦃this_target : ThisTarget⦄ where

from Prim.Native.Nat use ℕ, ◌+◌, ◌*◌, ◌/◌, ◌%◌
from std.Bool use cond
from native.Bool use leb
from std.Path use ◌≡◌, ◌∙◌, ap
from Rattle.base.specs use ok, int
from Rattle.eval.specs.EvalIr use eval_ir_in, finished, out_of_fuel
from Rattle.lower.specs.BaseSource use prelude_fuel
from Rattle.LoopSource use actual, call, standard
from Rattle.Turn use prefix, trips, total
from Rattle.Induct use all, cost
from Rattle.Effects use expected, process
from Rattle.Fuel use answer

abbrev pub word : ℕ → ℕ
word k = (${g.potential}) % 18446744073709551616

pub law : (x f : ℕ) → x < 18446744073709551616 →
  (eval_ir_in f (call x) actual).0 ≡
  cond (leb (${fixed} + ${p.turn} * trips x) f) (finished (ok (int (word (trips x))))) out_of_fuel
law x f h =
  let steps : prefix + cost (trips x) ≡ ${fixed} + ${p.turn} * trips x = grind in
  let value : total (trips x) 0 ≡ word (trips x) = grind in
  standard x f ∙ all x f ∙ ap (λ d. answer f d (total (trips x) 0)) steps ∙
    ap (answer f (${fixed} + ${p.turn} * trips x)) value

-- Both projections, including the final process on a short budget.
pub complete : (x f : ℕ) → x < 18446744073709551616 →
  eval_ir_in f (call x) actual ≡
  (cond (leb (${fixed} + ${p.turn} * trips x) f) (finished (ok (int (word (trips x))))) out_of_fuel, expected f)
complete x f h =
  let r = cond (leb (${fixed} + ${p.turn} * trips x) f) (finished (ok (int (word (trips x))))) out_of_fuel in
  ap (λ v. (v, (eval_ir_in f (call x) actual).1)) (law x f h) ∙ ap (λ p. (r, p)) (process f x)

pub limit : (x : ℕ) → x < 18446744073709551616 →
  (eval_ir_in prelude_fuel (call x) actual).0 ≡
  cond (leb (trips x) ${limit}) (finished (ok (int (word (trips x))))) out_of_fuel
limit x h =
  let fits : leb (${fixed} + ${p.turn} * trips x) prelude_fuel ≡ leb (trips x) ${limit} = grind in
  law x prelude_fuel h ∙ ap (λ b. cond b (finished (ok (int (word (trips x))))) out_of_fuel) fits
`;
}

// The caller sees the process at the end of the body. In a pure countdown
// the only possible changes in these examples come from dispatch. Predict
// their thresholds from the two call sites, then prove all short prefixes
// and prove stability for arbitrary fuel by a separate induction on fuel.
export function effects(p: Layout, g: ReturnType<typeof infer>) {
  const enough = p.guard + g.lag, front = 2 + p.prologue;
  const settled = g.before === g.after ? 2 : front + p.flag - p.pc + 1;
  if (settled > front + enough || p.leave > p.turn) throw Error("Unexpected guard layout");
  const state = (i: number) => i < 2 ? "installed" : i < settled ? "inBody" : "final";
  return `from RattleGenerated.Prelude use ThisTarget, ◌<◌
mod Effects ⦃this_target : ThisTarget⦄ where

from Prim.Native.Nat use ℕ, zero, suc
from std.Path use ◌≡◌, ap, refl, ◌∙◌
from std.Bool use Bool, true, false, cond
from native.Bool use leb
from Rattle.base.specs use ok, int
from Rattle.eval.specs.Process use Process
from Rattle.eval.specs.Store use with_bodies
from Rattle.eval.specs.EvalIr use finished, out_of_fuel, eval_ir_in, Machine
from Rattle.LoopSource use Old, blank, bs, run, after, installed, call, actual, same, reply, return-state
from Rattle.Spine use initial, ready, tested, past, count
from Rattle.Turn use counter, acc, prologue, total, trips
from Rattle.Induct use turns, cost
from Rattle.Reduce use compute
use Rattle.base.specs.Int64 as i

abbrev pub stable : Process
stable = Machine.process (ready 0 0 blank)

abbrev inBody : Process
inBody = with_bodies bs (Machine.process (initial 0 0 blank))

abbrev pub final : Process
final = with_bodies bs stable

abbrev branch : ℕ → ℕ → ℕ → Old → Bool → Process
branch f n t o b = Machine.process (run f ${p.branch} (tested n t o b)).1

both : (r : Bool → Process) (b : Bool) → r true ≡ stable → r false ≡ stable → r b ≡ stable
both r true ht hf = ht
both r false ht hf = hf

-- Every full turn leads back to the same process. The exit and
-- all partial paths leave it alone, including a failed nested call.
pub stays : (f n t : ℕ) (o : Old) →
    Machine.process (run f ${p.pc} (ready n t o)).1 ≡ stable
unfolding compute
${cases(p.turn, (pat, j, full) => {
    const lhs = "stays " + pat + " n t o =";
    if (j < enough) return lhs + " refl";
    const rest = full ? succ(j - p.guard) : String(j - p.guard);
    const hit = full ? "(stays f (counter n) (acc n t) (past n t o))" : "refl";
    return lhs + "\n  both (branch " + rest + " n t o) (i.less 0 n) " + hit + " refl";
  })}

keep : (f x v : ℕ) (b : Bool) →
    (reply (suc f) x (cond b (finished (ok (int v))) out_of_fuel) stable).1 ≡ final
unfolding compute
keep f x v true = refl
keep f x v false = refl

-- A success or a fuel stop inside the body leaves this same process
-- once there was enough fuel for the test.
complete : (f x : ℕ) → (eval_ir_in ${succ(front + enough)} (call x) installed).1 ≡ final
unfolding compute
complete f x =
  let g = ${succ(enough)} in
  let a = ${succ(p.prologue, "g")} in
  let bound : 0 < i.W = grind in
  let h = prologue g x ∙ turns (trips x) x 0 blank refl bound g in
  let kept : after a x ≡ stable = stays g x 0 blank in
  return-state a x ∙ ap (λ r. (reply a x r (after a x)).1) h ∙
    ap (λ p. (reply a x (cond (leb (cost (trips x)) g)
      (finished (ok (int (total (trips x) 0)))) out_of_fuel) p).1) kept ∙
    keep ${succ(p.prologue - 1, "g")} x (total (trips x) 0) (leb (cost (trips x)) g)

pub sizes : (count installed ≡ ${g.installed}) × (count inBody ≡ ${g.before}) × (count final ≡ ${g.after})
unfolding compute
sizes = (refl, refl, refl)

-- The installed process, then the process after entering the function,
-- then the process after its first comparison.
abbrev pub expected : ℕ → Process
${cases(settled, (pat, j) => "expected " + pat + " = " + state(j))}

stages : (f x : ℕ) → (eval_ir_in f (call x) installed).1 ≡ expected f
unfolding compute
${cases(front + enough, (pat, _, full) => "stages " + pat + " x = " + (full ? "complete f x" : "refl"))}

pub process : (f x : ℕ) → (eval_ir_in f (call x) actual).1 ≡ expected f
process f x = ap (λ p. (eval_ir_in f (call x) p).1) same ∙ stages f x
`;
}

// A loop over 1:n with one push per visit. Get the pushed word by
// reducing the actual loop body, then check it against the invariant.
import { code, heads, keep, fun, id, job, method, number } from "./input";
import { query } from "./checker";
import { fail, items, nice, shape, show } from "./terms";
import { Path, find, trace } from "./tape";

const n = code.length;
const imports = `from Prim.Native.Nat use ℕ, suc, zero, ◌<◌, ◌≤◌, ◌^◌, ◌+◌, ◌*◌, ◌%◌
from native.Bool use eqb
from std.Bool use Bool, cond, false, true
from std.List use List, [], ◌∷◌
from std.Option use none, some
from std.Path use ap, subst, refl, ◌∙◌, ◌≡◌
from julia.State use Frame, Ref, Cell, State
from julia.Lists use join, len, set
from unknown.BaseCalls use hop, Reaches
from unknown.Builder use begin, Building, last, name, initial
from unknown.BuildLoop use Result, done, visit, pair, range
from unknown.Common use moved, fn, i, less, at_most, sub, add
from unknown.Growth use Free, Live
from unknown.History use resources
from unknown.Local use Rest, Cells, cells, vals_of, method_at, state_at_in, frame_of, rest_of, calls_in, got_back_in
from unknown.PushImage use image
from unknown.Reads use after_test, after_value
from unknown.Vector use vector_at, one_longer
from unknown.Windows use Same
from unknown.WordSums use count`;

export function build() {
  if (!job.invariant || heads.length !== 1 || keep.length !== 1) fail("expected a prefix invariant and one range crossing one loop head");
  const [pc] = heads;
  const head = `abbrev pub head : (w : Rest) (g : Frame) (u : Rest) (p : Ref) (n k : ℕ) (d : Cell) (c : Cells ${n}) → State
head w g u p n k d c =
  let active = record (resources w u) { frame = record u.frame { afterwards = none }; below = g ∷ w.below } in
  state_at_in image active (${method}) ${pc}
    [ some (fn ${number}), some (i n), some (pair (suc k)), some (vector_at p), d ]
    (set (cells ${n} c) ${keep[0]!-1} (some (range n)))`;
  const [distance, event] = query(`${imports}
from unknown.Scan use Mark, scan
from julia.Choice use ours
${head}

abbrev question : (w : Rest) (g : Frame) (u : Rest) (p : Ref) (n k : ℕ) (d : Cell) (c : Cells ${n}) → ℕ × ℕ × Mark
question w g u p n k d c = scan ours 650 false 0 1 1 [ ${pc} ] [] [ ${id("push!")} ] (head w g u p n k d c)
`, true);
  if (event.op !== "invoke") fail("the loop did not reach push!: " + shape(event).slice(0,120));
  const arg = items(event.args[0]!)[2]?.args[0];
  if (!arg || arg.op !== "bits" || shape(arg.args[0]!) !== "named(16,empty)") fail("expected a pushed word");
  const value = show(nice(arg.args[1]!), true);

  const nonempty = trace(`start_in image ${number} [ i 2 ]`, 3000);
  const empty = trace(`start_in image ${number} [ i 0 ]`, 700);
  const target: [string, number] = [fun, pc!];
  const first = find(nonempty, 0, target), second = find(nonempty, first + 1, target);

  // Both visits use the same induction. The last visit returns directly.
  function round(final: boolean) {
    const at = final ? second : first;
    if (at + distance !== find(nonempty, at, "call push!")) fail("inconsistent push site");
    const begin = find(nonempty, at, "ret push!") + 1;
    const path = new Path(nonempty, begin, "got_back_in image (resources here r) f (vector_at (name w))", "Result prefix w g keep n");
    let tail: string;
    if (final) {
      path.let("stop : cond (eqb (suc k) n) true false ≡ true = grind").test(true, "stop", ["==", 2]);
      tail = path.finish(nonempty.length, "done prefix w g keep n r _ (subst (λ z. Building (name w) (prefix z) keep r) at_end next) kept (omega) refl");
    } else {
      path.let("more : cond (eqb (suc k) n) true false ≡ false = grind")
        .test(false, "more", ["==", 2])
        .let("inc : add (suc k) 1 ≡ suc (suc k) = omega")
        .word(["+", 2], "suc (suc k)", "inc").skip(second);
      tail = path.end(`rounds left w g (rest_of @) keep n (suc k) (some (i (suc k))) (vals_of ${n} @)
  live small (omega) fits' next kept`);
    }
    return `rounds ${final ? "zero" : "(suc left)"} w g u keep n k d c live small remaining fits built same =
  ${final ? "let at_end : suc k ≡ n = omega in\n  " : ""}let s = head w g u (name w) n k d c in
  let q = moved ${distance} s in let here = rest_of q in let f = frame_of q in
  hop ${distance} s q (Result prefix w g keep n) refl
    (visit prefix w g keep n k ${value} here f q (omega) fits (size k) refl built live same refl
    (λ r next kept fits'.
${tail.replace(/^/gm, "    ")}))`;
  }

  const start = `calls_in image w g (fn ${number}) [ i n ]`;
  function enter(positive: boolean) {
    const steps = positive ? nonempty : empty;
    const p = new Path(steps, 0, start, "Result prefix w g keep " + (positive ? "n" : "0"));
    // The empty vector's constructor also iterates. Only cut at tests of
    // the requested range following the last allocation.
    const range = find(steps, 0, [fun, keep[0]!]);
    p.test(positive, "test", find(steps, range, ["<=", 2]))
      .test(!positive, "test₂", ["<", 2]);
    if (!positive) return p.finish(steps.length, "done prefix w g keep 0 (initial w) _ built same (omega) refl");
    return p.skip(first).end(`rounds (n - 1) w g (rest_of @) keep n 0 none (vals_of ${n} @) live (grind) (grind) (omega) built same`);
  }

  return `${imports}
from Prim.Native.Nat use ◌-◌

-- The invariant supplied with the probes.
${job.invariant}

pub size : (k : ℕ) → len (prefix k) ≡ k
size zero = refl
size (suc k) = one_longer (prefix k) ${value} ∙ ap suc (size k)

${head}

pub rounds : (left : ℕ) (w : Rest) (g : Frame) (u : Rest) (keep : Ref → Type 0)
    (n k : ℕ) (d : Cell) (c : Cells ${n})
    → Live keep w → n < 2 ^ 63 → k + left + 1 ≡ n → k ≤ last
    → Building (name w) (prefix k) keep u → Same keep w.heap u.heap
    → Reaches (head w g u (name w) n k d c) (Result prefix w g keep n)
${round(true)}
${round(false)}

pub whole : (w : Rest) (g : Frame) (keep : Ref → Type 0) (n : ℕ)
    → Free w → Live keep w → n < 2 ^ 64
    → Reaches (${start}) (Result prefix w g keep (count n))
whole w g keep n free live word =
  let (built, same) = begin w keep free live in
  by_sign (at_most 1 n) refl built same
  where
    by_sign : (b : Bool) → at_most 1 n ≡ b → Building (name w) [] keep (initial w) → Same keep w.heap (initial w).heap
        → Reaches (${start}) (Result prefix w g keep (count n))
    by_sign true test built same =
      let test₂ : less n 1 ≡ false = grind in
      let positive : less 0 n ≡ true = grind in
      let size_is : count n ≡ n = rw positive refl in
      rw size_is (
${enter(true).replace(/^/gm, "      ")})
    by_sign false test built same =
      let test₂ : less (sub 1 1) 1 ≡ true = refl in
      let negative : less 0 n ≡ false = grind in
      let size_is : count n ≡ 0 = rw negative refl in
      rw size_is (
${enter(false).replace(/^/gm, "      ")})
`;
}

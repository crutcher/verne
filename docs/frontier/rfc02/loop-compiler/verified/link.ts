// Tie the physical ABI to the certificate. A wrong PC, tag, cost,
// operand or branch on either side makes the row equality fail.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analyse } from "../native/compile";
import { tree } from "./tree";

export function link(name: string, actual = false) {
  const listing = readFileSync(resolve(import.meta.dir, "../bench/ir/" + name + ".txt"), "utf8");
  const { routes, keys } = tree(listing);
  const { head, routes: paths } = analyse(listing);
  const cut = head + 1;
  const warm = paths.some(r => r.steps > r.fuel);
  const tags = Array.from({ length: routes }, (_, i) => "p" + i);
  const each = (f: (tag: string, n: number) => string) => tags.map(f).join("\n");
  const numeral = (n: number): string => n === 0 ? "zero" : "(suc " + numeral(n - 1) + ")";
  return `from RattleGenerated.Prelude use ThisTarget
mod Check${name}${actual ? " {𝓁}" : ""} ⦃this_target : ThisTarget⦄ where

from Prim.Native.Nat use ℕ, zero, suc, ◌-◌
from std.Bool use Bool, true, false
from std.Option use Option, some, none
from std.List use List, []
from std.Path use ◌≡◌, ap, refl, ◌∙◌, subst, sym
from native.Bool use eqb
from Rattle.eval.specs.EvalIr use State, Suspended, Answers, s_listen_with, s_listen_trace_with
from Rattle.xir.specs use XCode
from Rattle.Restore use complete
from Rattle.Rule use push, prefix, prefixTrace, lift
from Rattle.jump.specs use completed, Report${actual ? "\nfrom RattleDescriptions.Calls use ThisCall\nuse Rattle.jump.contracts {𝓁} as contract\nuse Rattle.entry.contracts {𝓁} as entry\nuse Rattle.resume.contracts {𝓁} as wrapper\nuse Rattle.eval.contracts {𝓁} as ordinary\nuse Rattle.invoke.contracts {𝓁} as top" : ""}
use Rattle.eval.specs.EvalIr as ev
from Rattle.resume.specs use observed, left
from Rattle.invoke.specs use ordinary as listened${actual ? "" : ", called"}
use Rattle.Start as setup
use Rattle.Loop${name} as shape
from Rattle.Loop${name}Source use call
from Rattle.eval.specs.Store use with_bodies
from Rattle.Loop${name}Source use installed${actual ? `
use Rattle.Loop${name}Source as source
from Rattle.eval.specs.Process use Process
from Rattle.eval.specs.Store use bodies_of` : ""}
from Rattle.Engine use target
from Rattle.entry.specs.Read use entered
from Rattle.entry.specs use ${name}_read as read, ${name}_entered as received
from Rattle.eval.specs.Lemmas.Machine use above
from Rattle.playback.specs use play, patch
from Rattle.plan.specs use ${name}_slots as pack, ${name}_plan as plan
from Rattle.Loop${name} use link, ${warm ? "start, " : ""}X, Old, Tag, ${tags.join(", ")}, same, step, paint, head, site, theorem, compiled
from Rattle.Compiler use Guarantees
from Rattle.Bridge use output, exact, code, fork, inverse, readback
from Rattle.verified.specs use ${name}_words as W, ${name}_step as machine, ${name}_run as execute
from Rattle.verified.specs.Walk use Out

abbrev tag : Tag → ℕ
${each((t, j) => `tag ${t} = ${j}`)}

abbrev key : ℕ → Tag
${each((t, j) => `key ${j + 1 === routes ? "_" : numeral(j)} = ${t}`)}

kt : (p : Tag) → key (tag p) ≡ p
${each(t => `kt ${t} = refl`)}

test : (p q : Tag) → eqb (tag p) (tag q) ≡ same p q
${each(p => each(q => `test ${p} ${q} = refl`))}

abbrev pub put : X → W
put x = (${keys.map(k => "x.a" + k).join(", ")})

abbrev get : W → X
get x = record { ${keys.map((k, j) => `a${k} = x.${j}`).join("; ")} }

row : (x : X) → machine (put x) ≡ code tag put x (step x)
row x = simp (fork tag put x)

${warm ? `patchWarm : (cs : List Suspended) (x : X) (o : Old) (w : Bool) (f : ℕ) (y : X) (g : ℕ) →
  patch (pack (put y)) g (above cs (start x o w f)) ≡ above cs (start y o w g)
patchWarm cs x o false f y g = refl
patchWarm cs x o true f y g = refl
` : ""}
install : (cs : List Suspended) (x : X) (o : Old) (f : ℕ) (y : X) (g : ℕ) →
  patch (pack (put y)) g (above cs (head x o f)) ≡ above cs (head y o g)
install cs x o f y g = ${warm ? "patchWarm cs x o o.warm f y g" : "refl"}

pub replayed : (d : ℕ) (ci : XCode) (cs : List Suspended) (x : X) (o : Old) (k f b : ℕ)
  (z : Out W) → z ≡ execute (put x) k f b →
  let c = site d ci in
  (s : State) × (play (push c cs).room ci c.bodies (plan z.1) (above cs (head x o f)) ≡ some s) ×
    (patch (pack z.0) z.2 s ≡ above cs (target c head paint o (compiled k x f b)))
replayed d ci cs x o k f b z post =
  let e = post ∙ exact tag put same test step machine row k x [] f b in
  rw e (complete tag put same step paint machine row pack (site d ci) head
    (link d ci) cs (install cs) x o f k b)

pub checked : (d : ℕ) (ci : XCode) (cs : List Suspended) (x : X) (o : Old) (k f b : ℕ)
  (z : Out W) → z ≡ execute (put x) k f b →
  Guarantees same step paint (site d ci) head cs x o k f b (readback key get k b z)
checked d ci cs x o k f b z post =
  let good = theorem d ci cs x o k f b in
  let e = post ∙ exact tag put same test step machine row k x [] f b in
  let sameResult = ap (readback key get k b) e ∙
    inverse tag put key get kt (λ a. refl) k b (compiled k x f b) good.0.2 good.0.0 in
  subst (Guarantees same step paint (site d ci) head cs x o k f b) (sym sameResult) good

${warm ? `warmFuel : (cs : List Suspended) (x : X) (o : Old) (w : Bool) (f : ℕ) →
  (above cs (start x o w f)).fuel ≡ f
warmFuel cs x o false f = refl
warmFuel cs x o true f = refl
` : ""}
fuel : (cs : List Suspended) (x : X) (o : Old) (f : ℕ) → (above cs (head x o f)).fuel ≡ f
fuel cs x o f = ${warm ? "warmFuel cs x o o.warm f" : "refl"}

abbrev pub Resumed : ℕ → XCode → List Suspended → X → Old → ℕ → ℕ → ℕ → Report → State → Type 1
Resumed d ci cs x o k f b r u =
  let c = site d ci in
  let s = above cs (head x o f) in
  let z = compiled k x f b in
  (r.0 ≡ true) × (r.1 ≡ k - z.turns) × (r.2 ≡ b - z.moves) ×
  (r.3 ≡ (output tag put k b z).5) ×
  (u ≡ above cs (target c head paint o z)) ×
  ((S : Type 0) (fa : Answers S) (a : S) →
    (s_listen_with fa b (push c cs).room ci c.bodies s a ≡
     s_listen_with fa r.2 (push c cs).room ci c.bodies u a) ×
    (s_listen_trace_with fa b (push c cs).room ci c.bodies s a ≡
     s_listen_trace_with fa r.2 (push c cs).room ci c.bodies u a))

-- The actual Rattle jump contract suffices to resume any listener,
-- including a listener with a different binding from playback.
pub jump : ${actual ? "(caller : ThisCall) " : ""}(d : ℕ) (ci : XCode) (cs : List Suspended) (x : X) (o : Old)
  (k f b : ℕ) (r : Report) (u : State) →
  let c = site d ci in
  let s = above cs (head x o f) in
  ${actual ? `contract.${name}_jump-ensures-as-written tt caller (push c cs).room
    record { now = ci } record { now = c.bodies } record { old = s; new = u } (put x) k b r` :
    "completed pack plan (execute (put x) k s.fuel b) (push c cs).room ci c.bodies s r u"} →
  Resumed d ci cs x o k f b r u
jump ${actual ? "caller " : ""}d ci cs x o k f b r u post =
  let c = site d ci in
  let s = above cs (head x o f) in
  let z = compiled k x f b in
  let good = (theorem d ci cs x o k f b).0 in
  let out = execute (put x) k s.fuel b in
  let eq = ap (λ g. execute (put x) k g b) (fuel cs x o f) in
  let res = replayed d ci cs x o k f b out eq in
  let got = post res.0 res.1 in
  let sameZ = eq ∙ exact tag put same test step machine row k x [] f b in
  let left = ap (λ m. m.2) got.0 ∙ ap (λ t. t.4) sameZ in
  let end = got.1 ∙ res.2 in
  (ap (λ m. m.0) got.0, ap (λ m. m.1) got.0 ∙ ap (λ t. t.3) sameZ,
    left, ap (λ m. m.3) got.0 ∙ ap (λ t. t.5) sameZ, end,
    λ S fa a.
      let proof = lift c cs z.moves (head x o f) (target c head paint o z) good.3 S fa a in
      let targetState = above cs (target c head paint o z) in
      rw (left, end)
        (prefix (push c cs) fa z.moves b s a targetState a good.0 proof,
         prefixTrace (push c cs) fa z.moves b s a targetState a good.0 proof))

${warm ? `readWarm : (cs : List Suspended) (x : X) (o : Old) (w : Bool) (f : ℕ) →
  read (above cs (start x o w f)).m.frame.slots ≡ some (put x)
readWarm cs x o false f = refl
readWarm cs x o true f = refl
` : ""}
decode : (cs : List Suspended) (x : X) (o : Old) (f : ℕ) →
  read (above cs (head x o f)).m.frame.slots ≡ some (put x)
decode cs x o f = ${warm ? "readWarm cs x o o.warm f" : "refl"}

-- This entry point takes only the evaluator state. It has no argument
-- for a second copy of the live words that could disagree with the slots.
pub enter : ${actual ? "(caller : ThisCall) " : ""}(d : ℕ) (ci : XCode) (cs : List Suspended) (x : X) (o : Old)
  (k f b : ℕ) (out : Option Report) (u : State) →
  let c = site d ci in
  let s = above cs (head x o f) in
  ${actual ? `entry.${name}_enter-ensures-as-written tt caller (push c cs).room
    record { now = ci } record { now = c.bodies } record { old = s; new = u } k b out` :
    "received (push c cs).room ci c.bodies s k b out u"} →
  (r : Report) × (out ≡ some r) × Resumed d ci cs x o k f b r u
enter ${actual ? "caller " : ""}d ci cs x o k f b out u post =
  let c = site d ci in
  let s = above cs (head x o f) in
  let accepted : W → Report → Type 0 = λ y r. completed pack plan (execute y k s.fuel b) (push c cs).room ci c.bodies s r u in
  let ok = subst (λ g. entered g s out u accepted) (decode cs x o f) post in
  elim out as (λ v. entered (some (put x)) s v u accepted →
    (r : Report) × (v ≡ some r) × Resumed d ci cs x o k f b r u) [
    | none ↦ λ bad. absurd bad
    | some r ↦ λ good. (r, refl, jump ${actual ? "caller " : ""}d ci cs x o k f b r u good)
  ] ok

-- The final wrapper calls the ordinary listener on the remaining
-- budget. State both postconditions of eval::s_listen verbatim.
${actual ? `pub ready : (caller : ThisCall) (d : ℕ) (ci : XCode) (cs : List Suspended) (x : X) (o : Old)
  (k f b : ℕ) (u : State) →
  let c = site d ci in
  wrapper.${name}_listen-requires tt caller (push c cs).room record { now = ci }
    record { now = c.bodies } record { old = above cs (head x o f); new = u } k b
ready caller d ci cs x o k f b u = tt
` : ""}
pub listen : ${actual ? "(caller : ThisCall) " : ""}(d : ℕ) (ci : XCode) (cs : List Suspended) (x : X) (o : Old)
  (k f b : ℕ) (answer : Option ev.Result) (t : State) →
  let c = site d ci in
  let s = above cs (head x o f) in
  let lim = (push c cs).room in
  ${actual ? `wrapper.${name}_listen-ensures-as-written tt caller lim
    record { now = ci } record { now = c.bodies } record { old = s; new = t } k b answer` :
    "observed received lim ci c.bodies s k b answer t"} →
  (ev.as_moved answer t ≡ ev.s_listen b lim ci c.bodies s) ×
  (ev.at_stop answer (ev.backtrace t) ≡ ev.at_stop answer (ev.s_listen_trace b lim ci c.bodies s))
listen ${actual ? "caller " : ""}d ci cs x o k f b answer t post =
  let c = site d ci in
  let lim = (push c cs).room in
  let hit = enter ${actual ? "caller " : ""}d ci cs x o k f b post.0 post.1 post.2 in
  let eq : left post.0 b ≡ hit.0.2 = ap (λ q. left q b) hit.1 in
  let tails = hit.2.5 Unit ev.refusing tt in
  (post.3 ∙ ap (λ n. ev.s_listen n lim ci c.bodies post.1) eq ∙ sym (ap (λ y. y.0) tails.0),
   post.4 ∙ ap (ev.at_stop answer)
     (ap (λ n. ev.s_listen_trace n lim ci c.bodies post.1) eq ∙ sym tails.1))
${actual ? `
-- Construct the promise exported by the ordinary Rattle listener
-- itself, on the original state and original budget.
pub substitute : (caller : ThisCall) (d : ℕ) (ci : XCode) (cs : List Suspended) (x : X) (o : Old)
  (k f b : ℕ) (answer : Option ev.Result) (t : State) →
  let c = site d ci in
  let s = above cs (head x o f) in
  let lim = (push c cs).room in
  wrapper.${name}_listen-ensures-as-written tt caller lim
    record { now = ci } record { now = c.bodies } record { old = s; new = t } k b answer →
  ordinary.eval_ir-s_listen-ensures-as-written tt caller b lim
    record { now = ci } record { now = c.bodies } record { old = s; new = t } answer
substitute caller d ci cs x o k f b answer t post =
  let h = listen caller d ci cs x o k f b answer t post in
  record { value = h.0; trace = h.1 }
` : ""}
-- Start at the three-instruction caller on the installed process.
-- No premise that the budget can even reach the first loop test.
abbrev pub before : ℕ → ℕ → State
before n f = ev.start_at 1 f (ev.entry (call n) (with_bodies none installed))

abbrev after : ℕ → ℕ → State
after n f = above (shape.saved n f) (head (shape.locals n) (shape.initial n) f)
${actual ? `
pub available : (who : ThisCall) (d n k f b : ℕ) (t : State) →
  let c = site (suc d) (call n) in
  top.${name}_call-requires tt who c.room record { now = c.top }
    record { now = c.bodies } record { old = before n f; new = t } k b
available who d n k f b t = tt
` : ""}
pub invoke : ${actual ? "(who : ThisCall) " : ""}(d n k f b : ℕ) (answer : Option ev.Result) (t : State) →
  let c = site (suc d) (call n) in
  ${actual ? `top.${name}_call-ensures-as-written tt who c.room record { now = c.top }
    record { now = c.bodies } record { old = before n f; new = t } k b answer →
  ordinary.eval_ir-s_listen-ensures-as-written tt who b c.room record { now = c.top }
    record { now = c.bodies } record { old = before n f; new = t } answer` : `called received ${cut} c.room c.top c.bodies (before n f) k b answer t →
  listened c.room c.top c.bodies (before n f) b answer t`}
invoke ${actual ? "who " : ""}d n k f b answer t post =
  let c = site (suc d) (call n) in
  let h = setup.start received c ${cut} (before n) (after n) (λ g. refl) (shape.entry d n)
    k f b answer t (λ g.
      let room : (push (site d (call n)) (shape.saved n g)).room ≡ c.room = omega in
      rw room at (listen ${actual ? "who " : ""}d (call n) (shape.saved n g)
        (shape.locals n) (shape.initial n) k g (b - ${cut}) answer t)) post in
  ${actual ? "record { value = h.0; trace = h.1 }" : "h"}
${actual ? `
-- The starting process now comes directly from the execution of
-- the definition on BaseSource.base_process.
abbrev application : ThisCall → ℕ → ℕ → ℕ → ℕ → ℕ → Option ev.Result → State → Process → Type 0
application who d n k f b answer t p =
  let s = ev.start_at 1 f (ev.entry (call n) (with_bodies none p)) in
  let lim = suc (suc d) in
  top.${name}_call-ensures-as-written tt who lim record { now = call n }
    record { now = bodies_of p } record { old = s; new = t } k b answer →
  ordinary.eval_ir-s_listen-ensures-as-written tt who b lim record { now = call n }
    record { now = bodies_of p } record { old = s; new = t } answer

pub loaded-call : (who : ThisCall) (d n k f b : ℕ) (answer : Option ev.Result) (t : State) →
  application who d n k f b answer t source.actual
loaded-call who d n k f b answer t =
  subst (application who d n k f b answer t) (sym source.same) (invoke who d n k f b answer t)
` : ""}
`;
}

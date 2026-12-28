import { readFileSync, writeFileSync } from "node:fs";
const rows=readFileSync("stores","utf8").trim().split("\n").map(l=>l.split("\t"));
if (process.argv[2]==="probe") {
  let text=`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from julia.State use State
from openbase.Vector use Data, begin, word
from openbase.Trace use Mark
from openbase.Watch use watch
use openbase.BatchWrites as B
`;
  for(const [id,count,pc,width] of rows) text+=`
abbrev pub enter${id} : ℕ → Data → ℕ → State
enter${id} n a x = begin B.image B.call${id} n a ${count==="1"?"[]":"[ word x ]"}

abbrev pub profile${id} : List (ℕ × Mark)
profile${id} = watch ${pc} ${width} 1200 0 (enter${id} 3 (λ _. 77) 42)
`;
  writeFileSync("src/StoreProbes.antt",text);
  process.exit(0);
}
// Two loops that write the same word into every cell, fill!(A, x) and zero(A).
// Extract the two branches and the store from the continuing iteration.
// The same frame, store lemma and fold are used for either destination.
for (const [id,arity,pc,width,it,dead,kept] of rows) {
  const events=[...readFileSync("w"+id,"utf8").matchAll(/\((\d+), openbase.Trace\.(\w+)(?: (\d+))?(?: (\d+))?\)/g)]
    .map(([,t,tag,j,v])=>({t:+t,tag,j:+j,v:+v}));
  const [head,again,last]=events.filter(e=>e.tag==="ended" && e.j===99);
  const alloc=events.find(e=>e.tag==="allocated");
  const site=events.find(e=>e.tag==="address")!;
  const store=events.find(e=>e.t===site.t+1)!;
  const start=events.filter(e=>e.tag==="test" && e.t<head.t && e.v===0).at(-1)!;
  const check=events.filter(e=>e.tag==="test" && e.t<site.t).at(-1)!;
  const limit=events.find(e=>e.tag==="test" && e.t>site.t)!;
  if(!!alloc!==(arity==="1") || store.tag!=="store" || store.j!==(alloc?0:42)) throw Error("unknown caller");
  const lap=again.t-head.t, tail=events.at(-1)!.t-last.t+12;
  const pre=start.t-(alloc?alloc.t+1:0);
  const delta=head.t-start.t, open=check.t-head.t, gap=site.t-check.t;
  const reach=limit.t-head.t, over=limit.t-store.t-1;
  const args=alloc?"n a":"n a x";
  const old=alloc?"zeros":"a", value=alloc?"0":"x";
  const argtypes=alloc?"ℕ → Data":"ℕ → Data → ℕ";
  const goal=`(n : ℕ) (a : Data)${alloc?"":" (x : ℕ)"}`;
  const assumption=alloc?"room":"fits";
  const buffer=alloc?"(made (start 0) 0)":"mem";
  const result=alloc?"ref vt (made (start 0) 1)":"arr";
  let slots="f.slots",vals=`(history ${width} prev)`;
  for(const j of dead.split(",").filter(Boolean)) slots=`(set1 ${slots} ${j} (Slots.read ${j} prev))`;
  for(const j of kept.split(",").filter(Boolean)) vals=`(set1 ${vals} ${j} (peek f.vals ${j}))`;
  const input=`(enter${id} n a ${value})`;
  const rhs=alloc?`let s = with_new (start 0) mt (8 * n) (cells n zeros) ${input} in
  with_new (start 0) vt 24 (header ${buffer} n).cells s`:input;
  const front=alloc?`
-- The definition refuses more words than that.
abbrev pub room : ℕ → Bool
room n = ltb (n * 9) 9223372036854775808

abbrev allocate : ℕ → List Cell → Do Val
allocate sz xs = do r ← new mt sz xs; give (ref mt r)

abbrev fresh : ℕ → Data → State
fresh n a = resume (run ${alloc.t} ${input}) (allocate (8 * n) (cells n zeros))

pub allocated : ${goal} → room n ≡ true → run ${alloc.t+1} ${input} ≡ fresh n a
allocated n a h =
  let s = run ${alloc.t} ${input} in
  let k : Bool → State = λ b. resume s (cond b (allocate (n * 8) (all_of n (some (int 0)))) (complain K.ArgumentError TOO_LARGE)) in
  let w : n * 8 ≡ 8 * n = omega in
  ap k h ∙ ap (λ sz. resume s (allocate sz (all_of n (some (int 0))))) w ∙ ap (λ xs. resume s (allocate (8 * n) xs)) (same n)
  where
    same : (k : ℕ) → all_of k (some (int 0)) ≡ cells k zeros
    same zero = refl
    same (suc k) = ap (λ xs. some (int 0) ∷ xs) (same k)
`:"";
  const ready=alloc?`ap (run ${pre}) (allocated n a h) ∙ `:"";
  const text=`from Prim.Native.Nat use ℕ, suc, zero, ◌+◌, ◌-◌${alloc?", ◌*◌":""}
from native.Bool use ltb
from std.Bool use Bool, false, true${alloc?", cond":""}
from std.List use [], ◌∷◌, List
from std.Option use some
from std.Path use ap, refl, sym, ◌∙◌, ◌≡◌
from julia.State use State, Val, item, Cell${alloc?", made, start, ref":""}
from julia.Rows use int, tuple_of${alloc?", complain":""}
from julia.Lists use set1${alloc?", all_of":""}
from julia.Verbs use give${alloc?", new, with_new, Do, ◌>>=◌":""}
${alloc?"from julia.Memory use TOO_LARGE\n":""}from julia.Bits use lifted
use julia.Known as K
from openbase.Vector use Data, rt, word, cells, raw${alloc?", header, mt, vt":", arr, mem"}
from openbase.Cuts use Answer, run, force, step, final, use_fact, returns
from openbase.Access use resume, offset, address, written
from openbase.Fold use fits, cost, walk, prefix, no_stop
from openbase.Bridge use history, reset
from openbase.Paint use paint
from openbase.Commit use patch, saved, commit
from openbase.Save use peek
from openbase.StoreProbes use enter${id}
use openbase.Slots as Slots
use openbase.Local as Local
${alloc?`
abbrev zeros : Data
zeros j = 0
`:""}${front}
abbrev ret : Bool → Val
ret b = ${result}

abbrev origin : ${argtypes} → State
origin ${args} = ${rhs}

abbrev pub patch_with : ${argtypes} → List Cell → State
patch_with ${args} = patch (origin ${args}) ${buffer} n

abbrev pub target : ${argtypes} → State
target ${args} = patch_with ${args} (cells n (paint ${old} ${value} n))

abbrev first : ${argtypes} → State
first ${args} = run ${pre} ${alloc?"(fresh n a)":input}

abbrev base : ${argtypes} → State
base ${args} = run ${delta} (force ${start.j} (first ${args}) false)

abbrev rebuild : ${argtypes} → ℕ → ℕ → State → State
rebuild ${args} k i prev =
  let s = patch (base ${args}) ${buffer} n (cells n (paint ${old} ${value} k)) in
  let v = tuple_of [ K.Int64, K.Int64 ] [ int i, int i ] in
  reset s (λ f. record f {
    slots = set1 ${slots} ${it} (some v);
    vals = ${vals};
  })

abbrev body : ${argtypes} → ℕ → Bool → State → State
body ${args} i u prev = rebuild ${args} (i - 1) i prev

pub init : ${goal} → base ${args} ≡ body ${args} 1 false (base ${args})
init ${args} = refl

mod _ ${goal} (i : ℕ) (u : Bool) (prev : State) where
  abbrev b : State
  b = body ${args} i u prev

  abbrev t : State
  t = run ${gap} (force ${check.j} (run ${open} b) true)

  abbrev p : State
  p = resume t (give (item rt ${buffer} (offset i)))

  abbrev end_test : State
  end_test = run ${over} (saved p (patch p ${buffer} n (cells n (paint ${old} ${value} i))) (word ${value}))

  pub reach : fits n ≡ true → ltb 0 i ≡ true → ltb (i - 1) n ≡ true → run ${reach} b ≡ end_test
  reach hn hi h =
    let e : offset i ≡ i - 1 = grind in
    let ok : ltb (offset i) n ≡ true = rw e h in
    let pass = use_fact (run ${open} b) ${check.j} (ltb (offset i) n) refl true ok in
    let addr : step t ≡ p = address ${buffer} t n (paint ${old} ${value} (i - 1)) refl i ok in
    let write_eq = written ${buffer} p n (paint ${old} ${value} (i - 1)) refl (offset i) ok ${value} ∙
          commit p ${buffer} n i ${old} ${value} refl e h (let pos : suc (i - 1) ≡ i = omega in pos) in
    ap (run ${reach-open}) pass ∙ ap (run ${over+1}) addr ∙ ap (run ${over}) write_eq

  abbrev after : State
  after = run ${lap-reach} (force ${limit.j} end_test false)

  pub back : after ≡ rebuild ${args} i (raw (i + 1)) after
  back = refl

  pub last : fits n ≡ true → ltb 0 i ≡ true → n ≡ i →
    final ${tail} b ≡ returns (target ${args}) (ret false)
  last hn hi eq =
    let bound : ltb (i - 1) n ≡ true = grind in
    let r : Local.equal i n ≡ true = grind in
    let l = use_fact end_test ${limit.j} (Local.equal i n) refl true r in
    let e : cells n (paint ${old} ${value} i) ≡ cells n (paint ${old} ${value} n) = ap (λ j. cells n (paint ${old} ${value} j)) (sym eq) in
    ap (final ${tail-reach}) (reach hn hi bound ∙ l) ∙
      ap (λ xs. returns (patch (origin ${args}) ${buffer} n xs) (ret false)) e

  pub next : fits n ≡ true → ltb 0 i ≡ true → ltb i n ≡ true → false ≡ false →
    run ${lap} b ≡ body ${args} (suc i) false after
  next hn hi h _ =
    let bound : ltb (i - 1) n ≡ true = grind in
    let r : Local.equal i n ≡ false = grind in
    let l = use_fact end_test ${limit.j} (Local.equal i n) refl false r in
    let eq : raw (i + 1) ≡ suc i = grind in
    ap (run ${lap-reach}) (reach hn hi bound ∙ l) ∙ back ∙ ap (λ j. rebuild ${args} i j after) eq ∙
      ap (λ j. rebuild ${args} j (suc i) after) (let k : i ≡ suc i - 1 = omega in k)

abbrev pub answer : ${argtypes} → Answer
answer ${args} = returns (target ${args}) (ret false)

abbrev pub length_cost : ℕ → ℕ
length_cost zero = ${start.t+45}
length_cost (suc k) = ${head.t} + cost ${lap} ${tail} k

${alloc?`-- For length one and more, and for sizes that the definition doesn't refuse.
-- In both other cases Julia does something else (crutcher/verne#3238).
`:""}pub correct : ${goal} → ${alloc?"ltb 0 n ≡ true → ":""}${assumption} n ≡ true →
  final (length_cost n) ${input} ≡ answer ${args}
correct zero a ${alloc?"pos ":"x "}h = ${alloc?"grind":"refl"}
correct (suc k) a ${alloc?"pos ":"x "}h =
  let n = suc k in
  let hn : fits n ≡ true = grind in
  let go : ltb (lifted 64 n) (lifted 64 1) ≡ false = grind in
  let e = ${ready}use_fact (first ${args}) ${start.j} (ltb (lifted 64 n) (lifted 64 1)) refl false go in
  prefix ${input} (body ${args} 1 false (base ${args})) ${head.t} (cost ${lap} ${tail} k)
    (length_cost n) (returns (target ${args}) (ret false)) refl
    (ap (run ${delta}) e ∙ init ${args})
    (walk n (target ${args}) (body ${args}) (after ${args}) (λ _ _. false) (λ _ _. false) ret ${lap} ${tail}
      (last ${args}) (λ _ _ _ _ _ _ z. no_stop z) (next ${args}) k 1 false (base ${args}) hn refl omega)
`;
  writeFileSync("src/Sweep"+id+".antt",text);
  console.log(id,"head",head.t,"lap",lap,"store",store.t-head.t);
}

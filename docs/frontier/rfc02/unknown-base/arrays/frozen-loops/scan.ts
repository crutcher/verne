// Write the proof for a loop that looks for the first zero, from the front or from the back, and keeps nothing but its index.
// scan.jl has found that index and the direction. The times and the places of the tests come from three runs of each call.
//     bun scan.ts probe     then have AnTT print t1, t1y, t1e, … of Calls.antt
//     bun scan.ts write
import {readFileSync,writeFileSync} from "node:fs";
const rows=readFileSync("scans","utf8").split("\n").filter(Boolean);

function probe(){
  let code=`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from julia.Rows use int
from julia.State use State, start
from julia.Run use booted
from openbase.Trace use Mark
from openbase.Watch use watch
from openbase.Vector use Data, add, arr, mem
use openbase.Scans as B
`;
  for(const r of rows) {
    const [id,k,pc,,,width]=r.split("\t");
    const end=k==="6"?", int 1":k==="7"?", int n":"";
    code+=`
abbrev pub enter${id} : ℕ → Data → State
enter${id} n a = booted (add (start 1000000) mem n a B.image) B.call${id} [ B.test, arr${end} ]
`;
    for(const [suffix,n,x] of [["",3,5],["y",3,0],["e",0,0]]) code+=`
abbrev pub t${id}${suffix} : List (ℕ × Mark)
t${id}${suffix} = watch ${pc} ${width} 2400 0 (enter${id} ${n} (λ _. ${x}))
`;
  }
  writeFileSync("src/Calls.antt",code);
}
function trace(id:string) {
  return [...readFileSync("t"+id,"utf8").matchAll(/\((\d+), openbase.Trace\.(\w+)(?: (\d+))?(?: (\d+))?\)/g)]
    .map(([,t,tag,j,v])=>({t:+t,tag,j:+j,v:+v}));
}
function generate(line:string) {
  const [id,,,slot,dir,width,dead,keep]=line.split("\t");
  const rev=dir==="-1", [ms,yes,empty]=["","y","e"].map(s=>trace(id+s));
  const heads=ms.filter(m=>m.tag==="ended"&&m.j===99);
  const [start,again,last]=heads.map(h=>h.t);
  const differs=(xs:typeof ms)=>ms.find(m=>m.tag==="test"&&xs.some(x=>x.tag===m.tag&&x.t===m.t&&x.j===m.j&&x.v!==m.v))!;
  const gate=differs(empty), hit=differs(yes), addr=ms.find(m=>m.tag==="address")!;
  const guard=ms.filter(m=>m.tag==="test"&&m.t<addr.t).at(-1)!;
  const end=ms.find(m=>m.tag==="test"&&m.t>hit.t)!;
  if(heads.length!==3 || !(gate.t<start && start<guard.t && guard.t<addr.t && addr.t<hit.t && hit.t<end.t && end.t<again))
    throw Error("no cursor schedule");
  const t=guard.t-start, gap=addr.t-guard.t, d=hit.t-start, more=end.t-hit.t, lap=again-start;
  const tail=Math.max(ms.at(-1)!.t-last,yes.at(-1)!.t-start)+8;
  const zero=empty.at(-1)!.t+5;
  let slots="f.slots",vals=`(history ${width} prev)`;
  for(const j of dead.split(",").filter(Boolean)) slots=`(set1 ${slots} ${j} (Slots.read ${j} prev))`;
  for(const j of keep.split(",").filter(Boolean)) vals=`(set1 ${vals} ${j} (peek f.vals ${j}))`;
  const lastWord=rev?"1":"n", next=rev?"offset x":"raw (x + 1)";
  const text=`-- A search for the first or the last zero, written by scan.ts. The turns count upwards, and the index can run either way.
from Prim.Native.Nat use ℕ, suc, zero, ◌+◌${rev?", ◌-◌":""}
from native.Bool use ltb
from std.Bool use Bool, true, false, cond
from std.Option use some
from std.Path use refl, sym, ap, ◌≡◌, ◌∙◌
from julia.State use State, Val
from julia.Verbs use give
from julia.Lists use set1
from julia.Rows use int, unit
from julia.Bits use lifted
from openbase.Calls use enter${id}
from openbase.Vector use Data, word, raw
from openbase.Access use resume, offset
from openbase.Bridge use reset, history
from openbase.Cuts use run, returns, Answer, final, point, fetch, use_fact, force
from openbase.Fold use fits, prefix, walk, cost, reduce
from openbase.Discover use join
${keep?"from openbase.Save use peek\n":""}use openbase.Local as Local
use openbase.Slots as Slots

abbrev position : ℕ → ℕ → ℕ
position n i = ${rev?"n - (i - 1)":"i"}

abbrev gate : ℕ → Data → State
gate n a = run ${gate.t} (enter${id} n a)

abbrev seed : ℕ → Data → State
seed n a = run ${start-gate.t} (force ${gate.j} (gate n a) false)

abbrev rebuild : ℕ → Data → State → ℕ → State
rebuild n a prev x = reset (seed n a) (λ f. record f {
  slots = set1 ${slots} ${slot} (some (int x));
  vals = ${vals};
})

abbrev body : ℕ → Data → ℕ → Val → State → State
body n a i u prev = rebuild n a prev (position n i)

abbrev stop : ℕ → Data → ℕ → Val → Bool
stop n a i u = Local.equal (raw (a (offset (position n i)))) 0

abbrev update : ℕ → Data → ℕ → Val → Val
update n a i u = cond (stop n a i u) (int (position n i)) unit

pub init : (n : ℕ) (a : Data) → fits n ≡ true → ltb 0 n ≡ true →
  run ${start} (enter${id} n a) ≡ body n a 1 unit (seed n a)
init n a hn pos =
  let q = ltb (lifted 64 n) (lifted 64 1) in
  let h : q ≡ false = grind in
  let e = use_fact (gate n a) ${gate.j} q refl false h in
  let eq : ${rev?"n":"1"} ≡ position n 1 = ${rev?"omega":"refl"} in
  sym (join ${gate.t} ${start-gate.t} (enter${id} n a)) ∙ ap (run ${start-gate.t}) e ∙
    ap (rebuild n a (seed n a)) eq

mod _ (n : ℕ) (a : Data) (i : ℕ) (u : Val) (prev : State) where
  abbrev x : ℕ
  x = position n i

  abbrev b : State
  b = body n a i u prev

  abbrev site : State
  site = run ${gap} (force ${guard.j} (run ${t} b) true)

  abbrev ask : State
  ask = run ${d-t-gap-2} (resume (point site x) (give (word (a (offset x)))))

  pub read : ltb (offset x) n ≡ true → run ${d} b ≡ ask
  read h =
    let e = use_fact (run ${t} b) ${guard.j} (ltb (offset x) n) refl true h in
    let f = fetch site n a x h refl refl refl refl in
    ap (run ${d-t}) e ∙ ap (run ${d-t-gap-2}) f

  abbrev check : State
  check = run ${more} (force ${hit.j} ask false)

  abbrev after : State
  after = run ${lap-d-more} (force ${end.j} check false)

  pub no : ltb (offset x) n ≡ true → stop n a i u ≡ false → run ${d+more} b ≡ check
  no h r = sym (join ${d} ${more} b) ∙ ap (run ${more}) (read h ∙ use_fact ask ${hit.j} (stop n a i u) refl false r)

  pub yes : ltb (offset x) n ≡ true → stop n a i u ≡ true →
    final ${tail} b ≡ returns (enter${id} n a) (int x)
  yes h r = ap (final ${tail-d}) (read h ∙ use_fact ask ${hit.j} (stop n a i u) refl true r) ∙ refl

  pub finish : (v : Bool) → ltb (offset x) n ≡ true → Local.equal x ${lastWord} ≡ true →
    stop n a i u ≡ v → final ${tail} b ≡ returns (enter${id} n a) (cond v (int x) unit)
  finish true h z r = yes h r
  finish false h z r =
    ap (final ${tail-d-more}) (no h r ∙ use_fact check ${end.j} (Local.equal x ${lastWord}) refl true z) ∙ refl

  pub last : fits n ≡ true → ltb 0 i ≡ true → n ≡ i →
    final ${tail} b ≡ returns (enter${id} n a) (update n a i u)
  last hn pos e =
    let h : ltb (offset x) n ≡ true = grind in
    let z : Local.equal x ${lastWord} ≡ true = grind in
    finish (stop n a i u) h z refl

  pub early : fits n ≡ true → ltb 0 i ≡ true → ltb i n ≡ true → stop n a i u ≡ true →
    final ${tail} b ≡ returns (enter${id} n a) (update n a i u)
  early hn pos e r =
    let h : ltb (offset x) n ≡ true = grind in
    yes h r ∙ ap (λ v. returns (enter${id} n a) (cond v (int x) unit)) (sym r)

  pub back : after ≡ rebuild n a after (${next})
  back = refl

  pub advance : fits n ≡ true → ltb 0 i ≡ true → ltb i n ≡ true → stop n a i u ≡ false →
    run ${lap} b ≡ body n a (suc i) (update n a i u) after
  advance hn pos e r =
    let h : ltb (offset x) n ≡ true = grind in
    let z : Local.equal x ${lastWord} ≡ false = grind in
    let inc : ${next} ≡ position n (suc i) = grind in
    ap (run ${lap-d-more}) (no h r ∙ use_fact check ${end.j} (Local.equal x ${lastWord}) refl false z) ∙
      back ∙ ap (rebuild n a after) inc

abbrev pub predicted : ℕ → Data → Answer
predicted zero a = returns (enter${id} 0 a) unit
predicted (suc k) a =
  let n = suc k in
  returns (enter${id} n a) (reduce (update n a) (stop n a) k 1 unit)

abbrev pub fuel : ℕ → ℕ
fuel zero = ${zero}
fuel (suc k) = ${start} + cost ${lap} ${tail} k

pub correct : (n : ℕ) (a : Data) → fits n ≡ true →
  final (fuel n) (enter${id} n a) ≡ predicted n a
correct zero a hn = refl
correct (suc k) a hn =
  let n = suc k in
  let pos : ltb 0 n ≡ true = grind in
  prefix (enter${id} n a) (body n a 1 unit (seed n a)) ${start} (cost ${lap} ${tail} k)
    (fuel n) (predicted n a) refl (init n a hn pos)
    (walk n (enter${id} n a) (body n a) (after n a) (update n a) (stop n a) (λ v. v) ${lap} ${tail}
      (last n a) (early n a) (advance n a) k 1 unit (seed n a) hn refl omega)
`;
  console.log(id,dir,start,lap,tail);
  writeFileSync("src/Fold"+id+".antt",text);
}
if(process.argv[2]==="probe") probe();
else for(const row of rows) generate(row);

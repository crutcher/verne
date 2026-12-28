// Write the proof of one loop that fills. The cuts are where the run of length 3 and the empty run part, at each address, and where a
// turn that goes on parts from the last one.
import {readFileSync, writeFileSync} from "node:fs";
type Event = { t:number, tag:string, j:number, v:number };
function trace(name:string) {
  const es=[...readFileSync(name,"utf8").matchAll(/\((\d+), openbase.Trace\.(\w+)(?: (\d+))?(?: (\d+))?\)/g)]
    .map(([,t,tag,j,v])=>({t:+t,tag,j:+j,v:+v}));
  if (es.at(-1)?.tag!=="ended" || es.at(-1)?.j===99) throw Error("exit: trace budget");
  return es;
}
function diverge(es:Event[], first:number, other:Event[], last:number) {
  const cut=es.find(m=>m.t>=first && m.tag==="test" &&
    other.some(e=>e.t-last===m.t-first && e.tag===m.tag && e.j===m.j && e.v!==m.v));
  if(!cut) throw Error("position: no pair of distinguishing guards");
  return cut;
}
const id=process.argv[2];
const [,sig,pc,width,roles,dead,kept,reads,op,back,owner]=readFileSync("meta","utf8").trim().split("\n").map(s=>s.split("\t")).find(a=>a[0]===id)!;
const events=trace("w"+id), empty=trace("e"+id);
const heads=events.filter(e=>e.tag==="ended" && e.j===99);
if(heads.length!==3) throw Error("position: ambiguous header");
const [head,again,last]=heads;
const turn=events.filter(e=>head.t<e.t && e.t<again.t);
const lap=again.t-head.t, tail=events.at(-1)!.t-last.t;
const start=diverge(events,0,empty,0), limit=diverge(turn,head.t,events,last.t);
const reach=limit.t-head.t;
if(start.t>=head.t || start.v || limit.v) throw Error("position: unexpected guard direction");
const delta=head.t-start.t;
// With two ranges side by side, Julia tests the second one only if the first one goes on.
const zipped=roles.includes("=zip");
function duplicate(test:Event, end:number) {
  const second=events.find(e=>e.t>test.t && e.t<end && e.tag===test.tag && e.j===test.j && e.v===test.v);
  if(zipped&&!second) throw Error("position: no zipped iterator guard");
  return zipped ? second! : test;
}
const repeatStart=duplicate(start,head.t), repeatEnd=duplicate(limit,again.t);
const beginAgain=repeatStart.t-start.t, endAgain=repeatEnd.t-limit.t;
const tailStart=zipped?`(force ${limit.j} later false)`:"later";
if(lap-reach-endAgain<1) throw Error("position: no back edge");
let slots="f.slots",vals=`(history ${width} prev)`;
for(const j of dead.split(",").filter(Boolean)) slots=`(set1 ${slots} ${j} (Slots.read ${j} prev))`;
for(const j of kept.split(",").filter(Boolean)) vals=`(set1 ${vals} ${j} (peek f.vals ${j}))`;
for(const p of roles.split(",")) {
  const [j,role]=p.split("=");
  const v=role==="scalar" ? "int i" : role==="zip" ? "zipped i" :
    `tuple_of [ K.Int64, K.Int64 ] [ int i, int ${role==="range"?"i":"(raw (i + 1))"} ]`;
  slots=`(set1 ${slots} ${j} (some (${v})))`;
}
const output:Record<string,string>={
  testzero:"λ j. cond (Local.equal (raw (a j)) 0) 1 0",
  testsource:"λ j. cond (Local.equal (raw (b j)) 0) 1 0",
  source:"b", negsource:"λ j. 18446744073709551616 - raw (b j)",
  input:"a", neginput:"λ j. 18446744073709551616 - raw (a j)",
  constant:"λ _. 7", zero:"λ _. 0", index:"λ j. suc j",
};
if(!output[op]) throw Error("update: unknown output");
const go=`enter${id} n a b`;
let current="entry", seen=head.t;
let defs="", proof="", chain:string[]=[];
const sites=turn.filter(e=>e.tag==="address");
if(sites.length!==reads.length+1) throw Error("write: missing address");
for(const [k,site] of sites.entries()) {
  const write=k===reads.length;
  const src=!write && reads[k]==="b", ref=src?"(start 1000003)":"mem";
  const buf=src?"b":"(mix a out (i - 1))";
  const guard=turn.filter(e=>e.tag==="test" && e.t>=seen && e.t<site.t).at(-1);
  const touch=turn.find(e=>e.t===site.t+1);
  if(!guard?.v || guard.t>=limit.t || touch?.tag!==(write?"store":"load"))
    throw Error("write: missing bounds guard or non-adjacent access");
  const state=`(run ${guard.t-seen} ${current})`;
  const end=write ? "saved p"+k+" (patch p"+k+" mem n (cells n (mix a out i))) (word (out (i - 1)))" :
    `resume p${k} (give (word (${src?"b":"a"} (i - 1))))`;
  const align=op.startsWith("test")?`ap (λ v. resume p${k} (save mem (offset i) v)) (canonical (Local.equal (raw (${op==="testzero"?"a":"b"} (i - 1))) 0)) ∙
          `:"";
  const operation=write ? `${align}written mem p${k} n ${buf} refl (offset i) ok (out (i - 1)) ∙
          commit p${k} mem n i a out refl e h (let pos : suc (i - 1) ≡ i = omega in pos)` :
    `${src?"source":"original"} p${k} ${ref} n i ${src?"b":"a out"} refl e ok`;
  defs+=`
  abbrev t${k} : State
  t${k} = run ${site.t-guard.t} (force ${guard.j} ${state} true)

  abbrev p${k} : State
  p${k} = resume t${k} (give (item rt ${ref} (offset i)))

  abbrev passed${k} : State
  passed${k} = ${end}
`;
  proof+=`    let pass${k} = use_fact ${state} ${guard.j} (ltb (offset i) n) refl true ok in
    let addr${k} : step t${k} ≡ p${k} = address ${ref} t${k} n ${buf} refl i ok in
    let op${k} : step p${k} ≡ passed${k} = ${operation} in
`;
  chain.push(`sym (join ${guard.t-seen} ${limit.t-guard.t} ${current}) ∙ ap (run ${limit.t-guard.t}) pass${k} ∙
      sym (join ${site.t-guard.t+2} ${limit.t-site.t-2} (force ${guard.j} ${state} true)) ∙
      ap (run ${limit.t-site.t-2}) (ap step addr${k} ∙ op${k})`);
  current="passed"+k;
  seen=touch.t+1;
}
if(seen>limit.t) throw Error("exit: guard before last write");
const text=`from Prim.Native.Nat use ℕ, suc, zero, ◌+◌, ◌-◌
from native.Bool use ltb
from std.Bool use Bool, false, true, cond
from std.List use [], ◌∷◌
from std.Option use Option, some, none
from std.Path use ap, refl, sym, ◌∙◌, ◌≡◌
from julia.State use State, Val, item, start, named, more, empty, typ, Ref
from julia.Rows use int, tuple_of
from julia.Lists use set1
from julia.Verbs use give
from julia.Bits use lifted
use julia.Known as K
from openbase.Vector use Data, rt, word, cells, raw, arr, mem
from openbase.Discover use join
from openbase.Deep use frames
from openbase.Cuts use Answer, run, force, step, final, use_fact, returns, see
from openbase.Access use resume, offset, address, written, save
from openbase.Fold use fits, cost, walk, prefix, no_stop
from openbase.Bridge use history, reset
from openbase.Commit use patch, saved
from openbase.Splice use mix, source, original, commit, done
from openbase.Save use peek
from openbase.StoreProbes use enter${id}
use openbase.Slots as Slots
use openbase.Local as Local

abbrev stamp : State → Option Ref × ℕ
stamp s = elim (frames s) [ f ∷ _ ↦ (f.method, f.pc) | _ ↦ (none, 0) ]

abbrev flag : Bool → ℕ
flag v = cond v 1 0

canonical : (v : Bool) → int (flag v) ≡ word (flag v)
canonical true = refl
canonical false = refl

abbrev zipped : ℕ → Val
zipped i =
  let t = named K.Tuple′ (more (typ K.Int64) (more (typ K.Int64) empty)) in
  let v = tuple_of [ K.Int64, K.Int64 ] [ int i, int i ] in
  tuple_of [ t, t ] [ v, v ]

abbrev ret : Bool → Val
ret _ = arr

abbrev pub length_cost : ℕ → ℕ
length_cost zero = ${empty.at(-1)!.t}
length_cost (suc k) = ${head.t} + cost ${lap} ${tail} k

mod _ (n : ℕ) (a b : Data) where
  abbrev pub out : Data
  out = ${output[op]}

  abbrev target : State
  target = patch (${go}) mem n (cells n out)

  abbrev pub answer : Answer
  answer = returns target arr

  abbrev first : State
  first = run ${start.t} (${go})

  abbrev pre : State
  pre = run ${beginAgain} (force ${start.j} first false)

  abbrev base : State
  base = run ${delta-beginAgain} ${zipped?`(force ${start.j} pre false)`:"pre"}

  pub owner : stamp base ≡ (some (start ${owner}), ${pc})
  owner = refl

  abbrev rebuild : ℕ → ℕ → State → State
  rebuild k i prev =
    let s = patch base mem n (cells n (mix a out k)) in
    reset s (λ f. record f {
      slots = ${slots};
      vals = ${vals};
    })

  abbrev body : ℕ → Bool → State → State
  body i u prev = rebuild (i - 1) i prev

  pub init : base ≡ body 1 false base
  init = refl

  mod _ (i : ℕ) (u : Bool) (prev : State) where
    abbrev entry : State
    entry = body i u prev
${defs.split("\n").map(line=>line?"  "+line:"").join("\n")}
    abbrev end_test : State
    end_test = run ${limit.t-seen} ${current}

    pub reach : fits n ≡ true → ltb 0 i ≡ true → ltb (i - 1) n ≡ true → run ${reach} entry ≡ end_test
    reach hn hi h =
      let e : offset i ≡ i - 1 = grind in
      let ok : ltb (offset i) n ≡ true = rw e h in
${proof.trimEnd().split("\n").map(line=>"  "+line).join("\n")}
      ${chain.join(" ∙\n      ")}

    abbrev later : State
    later = run ${endAgain} (force ${limit.j} end_test false)

    abbrev after : State
    after = run ${lap-reach-endAgain} ${tailStart}

    pub edge : stamp (run ${lap-reach-endAgain-1} ${tailStart}) ≡ (some (start ${owner}), ${back})
    edge = refl

    pub back : after ≡ rebuild i (raw (i + 1)) after
    back = refl

    pub last : fits n ≡ true → ltb 0 i ≡ true → n ≡ i →
      final ${tail} entry ≡ answer
    last hn hi eq =
      let bound : ltb (i - 1) n ≡ true = grind in
      let r : Local.equal i n ≡ true = grind in
      let l = use_fact end_test ${limit.j} (Local.equal i n) refl true r in
      let e = ap (λ j. cells n (mix a out j)) (sym eq) ∙ done n a out in
      sym (ap see (join ${reach} ${tail-reach} entry)) ∙ ap (final ${tail-reach}) (reach hn hi bound ∙ l) ∙
        ap (λ xs. returns (patch (${go}) mem n xs) arr) e

    pub next : fits n ≡ true → ltb 0 i ≡ true → ltb i n ≡ true → false ≡ false →
      run ${lap} entry ≡ body (suc i) false after
    next hn hi h _ =
      let bound : ltb (i - 1) n ≡ true = grind in
      let r : Local.equal i n ≡ false = grind in
      let l = use_fact end_test ${limit.j} (Local.equal i n) refl false r in
      let eq : raw (i + 1) ≡ suc i = grind in
      sym (join ${reach} ${lap-reach} entry) ∙ ap (run ${lap-reach}) (reach hn hi bound ∙ l) ∙
      ${zipped?`sym (join ${endAgain} ${lap-reach-endAgain} (force ${limit.j} end_test false)) ∙
      ap (run ${lap-reach-endAgain}) (use_fact later ${limit.j} (Local.equal i n) refl false r) ∙`:""}
      back ∙ ap (λ j. rebuild i j after) eq ∙
        ap (λ j. rebuild j (suc i) after) (let k : i ≡ suc i - 1 = omega in k)

pub correct : (n : ℕ) (a b : Data) → fits n ≡ true →
  final (length_cost n) (${go}) ≡ answer n a b
correct zero a b h = refl
correct (suc k) a b h =
  let n = suc k in
  let go : ltb (lifted 64 n) (lifted 64 1) ≡ false = grind in
  let e = use_fact (first n a b) ${start.j} (ltb (lifted 64 n) (lifted 64 1)) refl false go in
  prefix (${go}) (body n a b 1 false (base n a b)) ${head.t} (cost ${lap} ${tail} k)
    (length_cost n) (answer n a b) refl
    (sym (join ${start.t} ${delta} (${go})) ∙ ap (run ${delta}) e ∙
     ${zipped?`sym (join ${beginAgain} ${delta-beginAgain} (force ${start.j} (first n a b) false)) ∙
     ap (run ${delta-beginAgain}) (use_fact (pre n a b) ${start.j} (ltb (lifted 64 n) (lifted 64 1)) refl false go) ∙`:""}
     init n a b)
    (walk n (target n a b) (body n a b) (after n a b) (λ _ _. false) (λ _ _. false) ret ${lap} ${tail}
      (last n a b) (λ _ _ _ _ _ _ z. no_stop z) (next n a b) k 1 false (base n a b) h refl omega)
`;
writeFileSync("src/Sweep"+id+".antt",text);
console.log(id,sig,pc,roles,"head",head.t,"lap",lap,op);

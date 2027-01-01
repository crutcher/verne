// Eight reductions of Base take one loop below length 16, and another algorithm from there on. Write for each a proof of which way
// it goes; and for those that add or multiply, the answer for all lengths below 16. The times and the places come from runs on
// known vectors, and AnTT checks them.
//     bun write.ts probe      then have AnTT print inputs1, inputs2, … of Route.antt into g1, g2, …
//     bun write.ts write
import {readFileSync,writeFileSync} from "node:fs";

const rows=readFileSync("gates","utf8").trim().split("\n").map(s=>s.split("\t"));
function probe(){
  let text=`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from julia.State use State, start
from julia.Run use booted
from openbase.Trace use Mark
from openbase.Watch use watch
from openbase.Cuts use run, variables
from openbase.Vector use Data, add, arr, mem
use openbase.Reductions as B
`;
  for(const [i,,arity] of rows) {
    const args=Array.from({length:+arity-1},(_,j)=>"B.call"+i+"x"+(j+2));
    text+=`
abbrev pub enter${i} : ℕ → Data → State
enter${i} n a = booted (add (start 1000000) mem n a B.image) B.call${i}x1 [ ${[...args,"arr"].join(", ")} ]
abbrev pub inputs${i} : List (List (ℕ × Mark))
inputs${i} = [ ${[0,1,15,16].map(n=>`watch 0 0 480 0 (enter${i} ${n} (λ _. 1))`).join(",\n  ")} ]
-- how many type variables it has made by its end
abbrev pub made${i} : List ℕ
made${i} = [ ${[0,1,2,15].map(n=>`variables (run 3000 (enter${i} ${n} (λ _. 1))).heap`).join(", ")} ]
`;
  }
  writeFileSync("src/Route.antt",text);
}
if(process.argv[2]==="probe") probe();

// The questions before the switch are whether the length is 0 or 1. A function around _mapreduce can have asked both already.
function write(i:string,name:string){
  const [empty,one,short,long]=readFileSync("g"+i,"utf8").split(/\[\]\) ∷ /)
    .map(row=>[...row.matchAll(/\((\d+), openbase.Trace.test (\d+) (\d+)\)/g)]
      .map(([,t,j,v])=>({t:+t,j:+j,v:+v})));
  const differs=(xs:typeof short)=>short.find(m=>xs.some(x=>m.t===x.t&&m.j===x.j&&m.v!==x.v))!;
  const a=differs(empty), b=differs(one), c=differs(long);
  // Statement 32 of _mapreduce asks for n < 16, and the two questions before it are its own.
  const cuts=[...new Set([a,b,...short.filter(m=>m.t<c.t).slice(-2)])];
  if(c.j!==32||c.v!==1||cuts.length%2) throw Error("unrecognized schedule");
  let s=`-- ${name}: for a length of 2 or more, the state behind the question n < 16.
from Prim.Native.Nat use ℕ
from native.Bool use ltb
from std.Bool use Bool, true, false, cond
from std.Path use refl, ap, ◌≡◌, ◌∙◌
from julia.State use State
from openbase.Vector use Data
from openbase.Fold use fits
from openbase.Cuts use run, force
from openbase.Route use enter${i}
from openbase.Split use advance, miss, signed, small, pc
use openbase.Local as Local

mod _ (n : ℕ) (a : Data) where
  abbrev u : State
  u = enter${i} n a

  abbrev s0 : State
  s0 = run ${a.t} u
`;
  for(const [k,m] of cuts.entries()){
    const next=cuts[k+1]??c, d=next.t-m.t;
    s+=`
  abbrev s${k+1} : State
  s${k+1} = run ${d} (force ${m.j} s${k} false)

  r${k+1} : ltb 1 n ≡ true → run ${next.t} u ≡ s${k+1}
  r${k+1} h = advance u ${m.t} ${d} s${k} ${k?`(r${k} h)`:"refl"} ${m.j} (Local.equal n ${k%2}) refl false (miss n ${k%2} h refl)
`;
  }
  const k=cuts.length;
  s+=`
  abbrev pub residual : Bool → State
  residual b = run 1 (force ${c.j} s${k} b)

  pub route : fits n ≡ true → ltb 1 n ≡ true → (b : Bool) → ltb n 16 ≡ b →
    run ${c.t+1} u ≡ residual b
  route hn h b v = advance u ${c.t} 1 s${k} (r${k} h) ${c.j} (small n) refl b (signed n hn b v)

  branch : (b : Bool) → pc (residual b) ≡ cond b 34 84
  branch true = refl
  branch false = refl

  -- It goes on at statement 34 of _mapreduce below 16, and at 84 from 16 on.
  pub correct : fits n ≡ true → ltb 1 n ≡ true →
    pc (run ${c.t+1} u) ≡ cond (ltb n 16) 34 84
  correct hn h = ap pc (route hn h (ltb n 16) refl) ∙ branch (ltb n 16)
`;
  console.log(i,name,c.t,"earlier guards",k);
  writeFileSync("src/Gate"+i+".antt",s);
}
if(process.argv[2]==="write") for(const [i,name] of rows) write(i,name);

// Below 16 there are finitely many lengths. Each is run on open words, and has to end with the sum or the product.
function small(i:string,fuel:number,op:string){
  if(!["+","*"].includes(op)) throw Error("unknown word operation");
  const made=[...new Set(readFileSync("made"+i,"utf8").match(/\d+/g))];
  if(made.length!==1) throw Error("type variables that depend on the length");
  const pat=(k:number,base:string)=>"(suc ".repeat(k)+base+")".repeat(k);
  let s=`-- ${rows[+i-1][1]}: the whole answer for every length below 16, and all words.
from Prim.Native.Nat use ℕ, zero, suc, ◌${op}◌
from native.Bool use ltb
from std.Bool use true
from std.Path use refl, ◌≡◌
from julia.Rows use int
from openbase.Cuts use final, returns, variable, Answer
from openbase.Vector use Data, raw
from openbase.Route use enter${i}
from openbase.Gate${i} use residual, route
from openbase.Fold use prefix

abbrev pub fold : ℕ → Data → ℕ
fold zero a = ${op==="+"?0:1}
fold (suc zero) a = raw (a 0)
fold (suc (suc k)) a = raw (fold (suc k) a ${op} raw (a (suc k)))

abbrev pub answer : ℕ → Data → Answer
answer n a = returns (${"variable (".repeat(+made[0])}enter${i} n a${")".repeat(+made[0])}) (int (fold n a))

tail : (k : ℕ) (a : Data) → ltb (suc (suc k)) 16 ≡ true →
  final 3000 (residual (suc (suc k)) a true) ≡ answer (suc (suc k)) a
`;
  for(let k=0;k<14;k++) s+=`tail ${pat(k,"zero")} a h = refl\n`;
  s+=`tail ${pat(14,"m")} a h = grind

pub correct : (n : ℕ) (a : Data) → ltb n 16 ≡ true →
  final ${fuel+3000} (enter${i} n a) ≡ answer n a
correct zero a h = refl
correct (suc zero) a h = refl
correct (suc (suc k)) a h =
  let n = suc (suc k) in
  prefix (enter${i} n a) (residual n a true) ${fuel} 3000 ${fuel+3000} (answer n a) refl
    (route n a grind grind true h) (tail k a h)
`;
  writeFileSync("src/Short"+i+".antt",s);
}
if(process.argv[2]==="write") {
  for(const [i,,,op] of rows){
    if(op==="-") continue;
    const timing=readFileSync("src/Gate"+i+".antt","utf8").match(/run (\d+) u ≡ residual b/)!;
    small(i,+timing[1],op);
  }
}

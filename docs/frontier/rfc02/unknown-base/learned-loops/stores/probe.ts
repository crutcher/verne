// The runs that sweep.ts reads: one of length 3 and one of length 0 for each call.
import { readFileSync, writeFileSync } from "node:fs";
let source=`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from julia.State use State, ref, start
from julia.Run use booted
from openbase.Vector use Data, add, mem, arr, vt
from openbase.Trace use Mark
from openbase.Watch use watch
use openbase.Stores as B
`;
for(const row of readFileSync("meta","utf8").trim().split("\n")) {
  const [id,sig,pc,width]=row.split("\t");
  let j=1;
  const args=[...sig].map(c=>c==="a" ? "arr" : c==="b" ? "ref vt (start 1000002)" : `B.call${id}x${++j}`);
  let image="B.image";
  if(sig.includes("b")) image=`(add (start 1000002) (start 1000003) n b ${image})`;
  source+=`
abbrev pub enter${id} : ℕ → Data → Data → State
enter${id} n a b = booted (add (start 1000000) mem n a ${image}) B.call${id}x1 [ ${args.join(", ")} ]

abbrev pub profile${id} : List (ℕ × Mark)
profile${id} = watch ${pc} ${width} 4500 0 (enter${id} 3 (λ _. 77) (λ _. 55))

abbrev pub empty${id} : List (ℕ × Mark)
empty${id} = watch ${pc} ${width} 4500 0 (enter${id} 0 (λ _. 77) (λ _. 55))
`;
}
writeFileSync("src/StoreProbes.antt",source);

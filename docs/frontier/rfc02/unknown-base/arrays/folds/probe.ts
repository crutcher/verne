import {readFileSync, writeFileSync} from "node:fs";

let code = `from Prim.Native.Nat use ℕ, suc, ◌-◌
from std.List use List, [], ◌∷◌
from julia.State use State, start, Obj, Ending
from std.Option use Option
from openbase.Cuts use run
from julia.Run use booted
from openbase.Vector use add, mem, arr, Data
from openbase.Trace use Mark
from openbase.Watch use watch, sample
use openbase.BatchFolds as B
`;
for (const line of readFileSync("meta","utf8").trim().split("\n")) {
  const [id,family,pc,arity,,,,,,width] = line.split("\t");
  const args = [...Array.from({length:+arity-1},(_,i)=>"B.call"+id+"x"+(2+i)),"arr"];
  code+=`
abbrev pub enter${id} : ℕ → Data → State
enter${id} n a = booted (add (start 1000000) mem n a B.image) B.call${id}x1 [ ${args.join(", ")} ]

abbrev pub profile${id} : List (ℕ × Mark)
profile${id} = watch ${pc} ${width} 3000 0 (enter${id} 3 (${family==="2" ? "λ _. 0" : "λ i. suc i"}))

abbrev pub profile${id}b : List (ℕ × Mark)
profile${id}b = watch ${pc} ${width} 3000 0 (enter${id} 3 (${family==="2" ? "λ i. suc i" : +line.split("\t")[6]?"λ i. 3 - i":"λ _. 0"}))

abbrev pub profile${id}e : Option Ending × List Obj
profile${id}e = sample (run 2100 (enter${id} 0 (λ _. 0)))
`;
}
writeFileSync("src/FoldProbes.antt",code);

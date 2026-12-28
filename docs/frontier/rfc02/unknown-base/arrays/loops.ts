// The short-circuit loop has one invariant (Orbit.body). Infer the
// predicate from a small grammar and the time to its branch from traces.
import {readFileSync,writeFileSync} from "node:fs";
const marks = [...readFileSync("loop.txt","utf8").matchAll(/(\d+), openbase.Trace.local_test 8 ([01])/g)];
if (marks.length!==9) throw Error("expected three triples of branch probes");
for (let j=0; j<marks.length; j+=3) {
  const group = marks.slice(j,j+3);
  const delay = Number(group[0][1]) - 184;
  if (delay<1 || group.some(m=>m[1]!==group[0][1])) throw Error("time varies");
  const key = group.map(m=>m[2]).join("");
  const op = key==="100" ? "Local.equal (raw (a i)) 0" :
             key==="010" ? "Local.equal (raw (a i)) 1" :
             key==="001" ? "ltb (lifted 64 (raw (a i))) (lifted 64 0)" : null;
  if (!op) throw Error("unrecognized test");
  const id = j/3+1;
  const imports = key==="001" ? "from julia.Bits use lifted" : "use openbase.Local as Local";
  console.log("Any"+id,delay,op);
  writeFileSync("src/Any"+id+".antt",`-- Check the candidate on an arbitrary element and arbitrary frame history.
from Prim.Native.Nat use ℕ, suc
from native.Bool use ltb
from std.Bool use Bool, false, true
from std.Path use refl, ap, ◌≡◌, ◌∙◌
from julia.Rows use bool
from openbase.Vector use Data, raw
from openbase.Cuts use Answer, final, returns, fetch, use_fact
from openbase.Orbit use Sites, advance, enter, first, more, site
from openbase.Scan use fits, budget, any
use openbase.Scan as Scan
use openbase.Batch29 as B
${imports}

abbrev pub hit : Data → ℕ → Bool
hit a i = ${op}

pub cert : Sites B.pred${id} ${delay} hit
cert = record {
  init = λ n a. refl;
  start_loop = λ n a h. let s = first B.pred${id} n a in
    advance s n a 1 refl refl (λ pos. fetch (site s) n a 1 pos refl refl refl refl) h;
  empty = λ n a h. ap (final 30) (use_fact (first B.pred${id} n a) 4 (ltb 0 n) refl false h) ∙ refl;
  ask_bit = λ n a i prev. refl;
  found = λ n a i prev. refl;
  limit = λ n a i prev. refl;
  exhausted = λ n a i prev. refl;
  following = λ n a i prev. let s = more B.pred${id} ${delay} n a i prev in
    advance s n a (suc (suc i)) refl refl
      (λ pos. fetch (site s) n a (suc (suc i)) pos refl refl refl refl);
  repeat = λ n a i prev. refl;
}

pub correct : (n : ℕ) (a : Data) → fits n ≡ true →
  final (budget ${delay} n) (enter B.pred${id} n a) ≡ returns (enter B.pred${id} n a) (bool (any hit n a 0))
correct = Scan.correct B.pred${id} ${delay} hit cert

abbrev pub predicted : ℕ → Data → Answer
predicted n a = returns (enter B.pred${id} n a) (bool (any hit n a 0))
`);
}

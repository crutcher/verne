// Propose a slot for any finite list of source additions after gcd.
// The only part of the generated module controlled by input is a list
// of decimal bytes per statement and an in-range index of a prefix.
import {readFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {antt} from "../verified/workspace";

export function extension(srcs: Uint8Array[], age: number, contracts = false) {
  if (!Number.isSafeInteger(age) || age < 0 || age > srcs.length) throw Error("Bad age");
  const a = contracts ? "{𝓁} " : "";
  const where = contracts ? "Rattle.certificate.crate.proofs." : "Rattle.";
  const edit = srcs.map((bytes,i)=>`
abbrev src${i} : List ℕ
src${i} = [ ${Array.from(bytes).join(", ")} ]
abbrev p${i+1} : Process
p${i+1} = add p${i} src${i}
pub loaded${i} : Loaded p${i} src${i}
unfolding compute
loaded${i} = (refl, refl, refl, refl)
`).join("");
  return `from RattleGenerated.Prelude use ThisTarget
mod Extension ${a}⦃this_target : ThisTarget⦄ where
from Prim.Native.Nat use ℕ, suc
from std.Path use ◌≡◌, refl
from std.List use List, [], ◌∷◌
from std.Bool use true
from Rattle.eval.specs.Process use Process
from Rattle.eval.specs.Store use newest
from Rattle.eval.specs.Lemmas.Machine use above
from ${where}LoopgcdSource use installed, call
from ${where}Reduce use compute
from ${where}Rule use checked
from ${where}World use add, Loaded
from ${where}Decision ${a}use Slot, keep, test
from ${where}Reuse ${a}use Ticket, site, caller, saved, head, locals, initial

abbrev p0 : Process
p0 = installed
${edit}
abbrev pub current : Process
current = p${srcs.length}
abbrev pub w : ℕ
w = newest p${age}

pub ticket : Ticket current w
unfolding compute
ticket = record {
  access = (refl, λ n. refl, refl, refl);
  present = refl; code = λ ci. refl; less = refl; minus = refl;
  entry = λ d n f S fa s. checked (site current w (suc d) (call n)) fa 4 (caller current w n f) s
    (above (saved current w n f) (head current w (locals current w n) (initial current w n) f)) s refl }

abbrev pub slot : Slot (Ticket current)
slot = keep (Ticket current) w ticket
pub hit : test (Ticket current) slot w ≡ true
unfolding compute
hit = refl
`;
}

if (import.meta.main) {
  const [project, age, ...sources] = process.argv.slice(2);
  if (!project || !age || !sources.length)
    throw Error("Usage: bun extend.ts PROJECT INDEX STATEMENT.jl ...");
  const path = resolve(project,"src/Extension.antt");
  const text = extension(sources.map(s=>readFileSync(s)), Number(age));
  writeFileSync(path,text);
  const r = Bun.spawnSync([antt,"check","-j","1","--process-memory","7GiB","--step-limit","400000000",
    "--no-advice","src/Extension.antt"],{cwd:project});
  console.log(r.success?"certified":"miss",path);
  if (!r.success) {
    console.error((r.stdout.toString()+r.stderr.toString()).slice(0,1000));
    process.exit(1);
  }
}

// Refine a stage by checking both the reason and the streams. The image
// guard reports slot keys after its fixed prefix.
import { join } from "node:path";
import { root } from "./common";
const front = join(root,"from-text");
const { check, open } = await import(join(front,"project.ts"));
const { header, input } = await import(join(front,"claims.ts"));
const tests = `from own.Front use Result
from julia.State use unsupported, gave_up
from julia.Meaning use stopped
from julia.Lists use same, upto, len
from std.Bool use Bool, true, false
from std.Path use ap
from text.TextBytes use bytes

abbrev blocked : Result → Bool
blocked (observed (ended (stopped (gave_up w))) [] []) =
  let pre = bytes "old method not ruled out for" in same (upto (len pre) w) pre
blocked _ = false

abbrev absent : Text → Result → Bool
absent x (observed (ended (stopped (unsupported w))) [] []) =
  same w (join (bytes "a name that this image doesn't have: ") x)
absent x _ = false
`;
export async function stops(dir:string, xs:{id:string,src:Buffer,fuel:number,slug:string}[]) {
  if (!xs.length) return;
  const source = header+tests+xs.map(x=>{
    const name = x.slug==="sum_grouping"?"sum":x.slug==="fraction_to_float"?"//":"";
    const p = name?'(absent (bytes "'+name+'"))':"blocked";
    const args = "src_"+x.id+" "+x.fuel;
    return input(x)+`
pub reason_${x.id} : ${p} (from_text ${args}) ≡ true
${open}
reason_${x.id} = ap ${p} (same_run ${args}) ∙ refl
`;
  }).join("");
  const t=check(dir,{Reasons:source},false,1);
  if (!t.ok) throw Error("Could not confirm stop reasons. See "+join(dir,"check.log"));
}

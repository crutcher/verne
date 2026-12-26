// The expected bytes are a conjecture. Only a successful check of the
// equality in claim() can promote it to a theorem.
import { join } from "node:path";
import { antt, check, open } from "./project";

export type Input = {id:string, src:Buffer | Buffer[], fuel:number};
export type Answer = {status:number, out:number[], err:number[], caught?:string};
export const reason = {
  refused_parse: "parser rejected the source, gave a diagnostic or could not make an Expr",
  refused_lower: "lowerer reported an error resolving the statement",
  refused_form: "lowerer emitted unreachable in a statement or method",
  refused_warning: "lowerer issued a warning that the driver cannot render",
  refused_translation: "translation requires ordinary IR or a single closed, named method",
  refused_definition: "definition could not decide dispatch or subtyping with this image",
  missing_row: "definition lacks a primitive, a binding or another operation",
  inconsistent: "definition found an inconsistent state",
  undefined_run: "definition reached undefined behavior",
  refused_fuel: "definition did not finish a statement within the move budget",
  raised: "definition ended with an uncaught exception",
  exited: "definition observed an explicit exit",
  returned: "definition returned normally",
};
const likely = ["missing_row", "returned", "raised", "refused_definition", "refused_translation", "refused_form"];
const choices = [...new Set([...likely, ...Object.keys(reason)])].join(", ");
export const header = `from std.List use List, [], ◌∷◌
from std.Path use refl, ◌≡◌, ◌∙◌
from julia.Lists use join
from julia.State use Text
from julia.Meaning use ended, came_back, fell
from own.Front use from_text, from_prompts, same_run, same_session, observed, quick_prompts, fast
from own.Stage use Stage, ${choices}
`;

function literal(src:Buffer) {
  const parts:string[] = [];
  for (let i=0; i<src.length; i+=240) parts.push("[ "+[...src.subarray(i,i+240)].join(", ")+" ]");
  return parts.reduceRight((tail,z)=>tail==="[]"?z:"(join "+z+" "+tail+")","[]");
}
export function input(x:Input) {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(x.id) || !Number.isSafeInteger(x.fuel) || x.fuel<=0)
    throw Error("Bad input name or move bound");
  const list=Array.isArray(x.src);
  const bytes=Array.isArray(x.src)?"[ "+x.src.map(literal).join(", ")+" ]":literal(x.src);
  return `
abbrev pub src_${x.id} : ${list?"List Text":"Text"}
src_${x.id} = ${bytes}
`;
}
export function probe(x:Input) {
  return input(x)+`
pub stage_${x.id} : Stage (${Array.isArray(x.src)?"quick_prompts":"fast"} src_${x.id} ${x.fuel})
${open}
stage_${x.id} = search (${choices}) steps 32000000
`;
}

export function claim(x:Input, stdout:Buffer, stderr:Buffer, exception?:string) {
  const docs=Array.isArray(x.src), args="src_"+x.id+" "+x.fuel;
  const end=exception?"(fell "+literal(Buffer.from(exception))+")":"came_back";
  return input(x)+`
pub claim_${x.id} : ${docs?"from_prompts":"from_text"} ${args} ≡ observed (ended ${end}) ${literal(stdout)} ${literal(stderr)}
${open}
claim_${x.id} = ${docs?"same_session":"same_run"} ${args} ∙ refl
`;
}

// Inspect the constructor selected by proof search. This only diagnoses a
// stop. A stage by itself never counts as a theorem about output.
export function stages(dir:string, xs:Input[], threads=2) {
  const name="Stages";
  const r=check(dir,{[name]:header+xs.map(probe).join("")},false,threads);
  const file=join(dir,"lower.contracts.cache","Rattle-lower-specs."+name+".oantt");
  const printed=Bun.spawnSync([antt,"print",file],{maxBuffer:96*1024*1024});
  const found=new Map<string,keyof typeof reason>();
  if (printed.exitCode===0) {
    for (const m of printed.stdout.toString().matchAll(/^"Rattle-lower-specs\.Stages\.stage_(\w+)\.@unfolding" = .*?"Rattle-lower-specs\.Stage\.(\w+)"\)\)$/gm))
      if (Object.hasOwn(reason,m[2]!)) found.set(m[1]!,m[2]! as keyof typeof reason);
  }
  // In a failed batch only keep the current inputs, and never a failed declaration.
  const ids=new Set(xs.map(x=>x.id));
  for (const id of found.keys()) {
    if (!ids.has(id) || r.log.includes("stage_"+id+" = search")) found.delete(id);
  }
  if (r.ok && found.size!==ids.size) throw Error("Cannot read stage witnesses in "+file);
  return {...r,found};
}

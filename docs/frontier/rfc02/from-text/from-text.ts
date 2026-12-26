// Run only trusted files. The command executes Julia to propose the answer,
// then asks the checker to derive it again from the exact same bytes.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check, here, prepare, read } from "./project";
import { claim, header, reason, stages, type Answer, type Input } from "./claims";
import { reference } from "./corpus";
import { refusals } from "./refusal";

export function candidate(x:Input, a:Answer) {
  const out=Buffer.from(a.out);
  if (a.status===0) return claim(x,out,Buffer.from(a.err));
  // rc1 renders LoadError and the backtrace outside the definition's run.
  // Only ask about an exception when we have its type and no preceding log.
  const e=Buffer.from(a.err).toString().match(/^ERROR: LoadError: ([A-Za-z_][A-Za-z0-9_]*)(?::|\(|\n)/);
  const name=a.caught??e?.[1];
  if (a.status===1 && name && !Array.isArray(x.src)) return claim(x,out,Buffer.alloc(0),name);
  return undefined;
}

function main(args:string[]) {
  const examples=args[0]==="--examples";
  if (args.length!==1 || (!examples && args[0]!.startsWith("-")))
    throw Error("Usage: bun from-text.ts FILE.jl | --examples");
  const files=examples?["three","loop","gcds"].map(n=>join(here,"examples",n+".jl")):args;
  const inputs=files.map((path,i)=>({id:"Program"+(i+1),src:readFileSync(path),fuel:examples?6000:12000}));
  const dir=prepare();
  console.error("Checking in "+dir);
  const answers=inputs.map(x=>reference(dir,x.src));
  const parts=inputs.map((x,i)=>candidate(x,answers[i]!));
  if (parts.every(Boolean)) {
    const source = examples ? header+"from own.Three use source as three_bytes\nfrom own.Gcd use source as gcd_bytes\n"+parts.join("")+`
pub three_file : src_Program1 ≡ three_bytes
three_file = refl
pub gcd_file : src_Program3 ≡ gcd_bytes
gcd_file = refl
` : header+parts.join("");
    const r=check(dir,{File:source},examples,examples?2:1);
    if (r.ok) {
      console.error("Checked in "+r.seconds.toFixed(2)+" s. "+join(dir,"src/File.antt"));
      if (examples) console.error("Checked the all-input theorem in "+join(dir,"src/Gcd.antt"));
      console.log(read(join(dir,"src/File.antt")));
      return;
    }
    writeFileSync(join(dir,"candidate.log"),r.log);
    console.error(r.log.split("\n").filter(l=>/^(error:| *-->)/.test(l)).slice(0,6).join("\n"));
  }
  const r=stages(dir,inputs,examples?2:1);
  if (!r.ok) writeFileSync(join(dir,"stage.log"),r.log);
  for (const [i,x] of inputs.entries()) {
    const stage=r.found.get(x.id);
    if (!stage) {
      const limited=r.log.includes("more than 32000000 steps");
      if (limited && refusals(dir,[x],1).has(x.id))
        console.error(files[i]+" — definition stopped or ran out of moves. Exact stage search exceeded 32 million steps.");
      else if (limited && refusals(dir,[x],1,true).has(x.id))
        console.error(files[i]+" — "+reason.refused_translation);
      else console.error(files[i]+" — "+(limited?"stage search exceeded 32 million steps":"checker could not classify this run")+". See "+join(dir,"stage.log"));
    }
    else if (stage==="raised" || stage==="returned" || stage==="exited")
      console.error(files[i]+" — "+reason[stage]+". "+(parts[i]?"The candidate equality did not check.":"No matching rc1 ending could be read."));
    else console.error(files[i]+" — "+reason[stage]);
  }
  process.exitCode=1;
}
if (import.meta.main) main(process.argv.slice(2));

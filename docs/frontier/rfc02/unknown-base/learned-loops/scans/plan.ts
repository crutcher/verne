import {readFileSync, writeFileSync} from "node:fs";
export const get=(f:string)=>readFileSync(f,"utf8");
export const put=(f:string,s:string)=>writeFileSync(f,s);
export const rows=get("meta").trimEnd().split("\n").map(line=>{
 const [id,sig,pc,width,kind,z,ex,slots,dead,keep,pre,lap,end,fam,back,owner]=line.split("\t");
 return {id,sig,pc,width,kind,z:+z,ex:+ex,slots,dead,keep,pre,lap,end,fam:+fam,back,owner};
});
export type Row = typeof rows[number];
export const vecs=["","λ i. suc i","λ _. 0","λ i. 4 - i","λ i. suc i","λ i. suc i","λ _. 7"];
export const right=["","λ i. suc i","λ _. 0","λ i. suc i","λ i. suc (suc i)","λ i. i","λ i. suc i"];
export function probes(r:Row){
 const regular={locate:1,backward:1,exists:1,every:2,ordered:1,lex:1,eq:1,ne:1,unit:1,alike:6,repeat:6}[r.kind]!;
 const other={locate:[2],backward:[2],exists:[2],every:[1],ordered:[3],lex:[4,5],eq:[4],ne:[4],unit:[],alike:[1],repeat:[1]}[r.kind]!;
 return [regular,...other];
}
if(import.meta.main){
 let s=`from Prim.Native.Nat use ℕ, suc, ◌-◌
from std.List use List, [], ◌∷◌
from julia.State use State, start, ref
from julia.Run use booted
from openbase.Vector use add, mem, arr, vt, Data
from openbase.Trace use Mark
from openbase.Watch use watch
use openbase.Scene as B
`;
 for(const r of rows){
  const {id,sig,width,pc}=r;
  let k=2;
  const two=sig.includes("b");
  const args=[...sig].map(x=>x==="a"?"arr":x==="b"?"ref vt (start 1000002)":`B.call${id}x${k++}`);
  const world=two?"(add (start 1000002) (start 1000003) n b B.image)":"B.image";
  s+=`
abbrev pub enter${id} : ℕ → Data → Data → State
enter${id} n a b = booted (add (start 1000000) mem n a ${world}) B.call${id}x1 [ ${args.join(", ")} ]

abbrev pub paths${id} : List (List (ℕ × Mark))
paths${id} = [
  ${probes(r).map(k=>`watch ${pc} ${width} 5000 0 (enter${id} 4 (${vecs[k]}) (${right[k]}))`).join(",\n  ")} ]
`;
 }
 put("src/Plans.antt",s);
}

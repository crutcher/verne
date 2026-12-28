import {get,put,rows,type Row} from "./plan";
export type Mark={t:number,tag:string,j:number,v:number,k?:number,idx?:number};
export type Route={name:string,ms:Mark[],len:number};
export const fixed=(j:string)=>j==="1"?"mem":"(start 1000003)";
export function schedule(r:Row) {
 const paths:Mark[][]=[];
 let tmp:Mark[]=[];
 for(const [,t,tag,j,v] of get("p"+r.id).matchAll(/\((\d+), openbase.Trace\.(\w+)(?: (\d+))?(?: (\d+))?\)/g)){
   tmp.push({t:+t,tag,j:+j,v:+v});
   if(tag==="ended" && j!=="99"){paths.push(tmp);tmp=[]}
 }
 if(!paths.length || tmp.length) throw Error("position: trace incomplete");
 const [ms,...others]=paths;
 const head=(m:Mark)=>m.tag==="ended"&&m.j===99;
 const hs=ms.filter(head);
 if(hs.length!==4-r.z+r.ex)throw Error("position: header mismatch");
 const routes:Route[]=[];
 function add(name:string, list:Mark[],from:number,to:number,reads:string){
   const todo=reads?reads.split(","):[];
   const actions:Mark[]=[];
   for(const m of list.filter(m=>m.t>=from&&m.t<to&&!head(m))){
      if(m.tag==="load")continue;
      const x={...m,t:m.t-from};
      if(m.tag==="address"){
        const [k,i]=todo.shift()?.split(":")??[];
        const rev=r.kind==="backward";
        const pos=rev?name==="tail"?+i:name.startsWith("hit")?+i+3:+i-1:
            name==="tail"?+i-1:name.startsWith("hit")?+i-4+r.z:+i;
        if(pos!==m.j||list.find(v=>v.t===m.t+1)?.tag!=="load")throw Error("position: unexpected address");
        x.k=+k;
        x.idx=rev?-1:name==="seed"?pos-1:pos-1-(name==="tail"?3:r.z);
      } else if(!m.tag.endsWith("test"))throw Error("write: effect");
      actions.push(x)
   }
   if(todo.length) throw Error("position: missing load");
   routes.push({name,ms:actions,len:to-from});
 }
 add("seed",ms,0,hs[0].t,r.pre);
 add("again",ms,hs[0].t,hs[1].t,r.lap);
 add("tail",ms,hs[3-r.z].t,ms.at(-1)!.t,r.end);
 for(const [j,a] of others.entries()){
   if(a.filter(head).length!==1||a.find(head)?.t!==hs[0].t) throw Error("exit: first disagreement not immediate");
   add("hit"+j,a,hs[0].t,a.at(-1)!.t,r.end);
 }
 return routes;
}
export function rebuilt(r:Row){
 const q=(s:string)=>s.split(",").filter(Boolean);
 function expr(s:string):string{
   if(s[0]==="("){
     let d=0;
     for(let j=1;j<s.length-1;j++){
       const c=s[j];if(c==="(")d++;if(c===")")d--;
       if(!d&&c===",")return `(pair ${expr(s.slice(1,j))} ${expr(s.slice(j+1,-1))})`;
     }
   }
   if(s==="rev")return "(int (n - i))";
   if(s[0]==="i")return `(int ${["i","(suc i)","(suc (suc i))"][+s[1]]})`;
   if(s[0]==="a"||s[0]==="b")return `(word (${s[0]} ${s[1]==="1"?"i":"(i - 1)"}))`;
   throw Error("update: "+s)
 }
 let slots="f.slots",vals=`(history ${r.width} prev)`;
 for(const j of q(r.dead))slots=`(set1 ${slots} ${j} (Slots.read ${j} prev))`;
 for(const j of q(r.keep))vals=`(set1 ${vals} ${j} (peek f.vals ${j}))`;
 for(const lab of r.slots.split(";").filter(Boolean)){
   const [j,v]=lab.split("=");
   slots=`(set1 ${slots} ${j} (some ${expr(v)}))`;
 }
 return `reset (seed n a b) (λ f. record f { slots = ${slots}; vals = ${vals} })`;
}
export const imports=(r:Row)=>`from Prim.Native.Nat use ℕ, suc, zero, ◌+◌, ◌-◌, ◌%◌
from native.Bool use eqb, ltb, leb
from std.Bool use Bool, cond, true, false, not
from std.List use List, [], ◌∷◌
from std.Option use some
from std.Path use ap, refl, sym, ◌≡◌, ◌∙◌
from julia.State use Val, State, start
from julia.Rows use int, bool, unit
from julia.Lists use set1
from julia.Bits use lifted
from openbase.Vector use Data, raw, word, mem
from openbase.Cuts use run, force, final, see, Answer, returns, use_fact
from openbase.Access use offset
from openbase.Read use pair, took, code, index, take
from openbase.Save use read, peek
from openbase.Bridge use history, reset, choose
from openbase.Discover use join
from openbase.Reach use Reaches, Ends, chain, finish
from openbase.Fold use fits
use openbase.Slots as Slots
use openbase.Local as Local
from openbase.Plans use enter${r.id}
`;
export const args="(n : ℕ) (a b : Data)";
export const lapargs=args+" (i : ℕ) (prev : State)";
export const base=(seed:boolean)=>seed?"startState n a b":"body n a b i prev";
export const init=(r:Row)=>`abbrev startState : ℕ → Data → Data → State
startState n a b = enter${r.id} n a b
`;
export function read(m:Mark){
 const d=m.idx!;
 const idx=d===-1?"(n - suc i)":["i","(suc i)","(suc (suc i))"][d];
 return {buf:fixed(String(m.k)),arr:m.k===1?"a":"b",idx};
}
export function consume(m:Mark,s:string,seed:boolean){
 if(m.tag==="address"){
   const {buf,arr,idx}=read(m);
   return `took ${s} ${buf} ${seed?m.idx:idx} ${arr}`;
 }
 return `${m.tag==="test"?"force":"Local.force"} ${m.j} ${s} ${!!m.v}`;
}
function unroll(r:Row,route:Route){
 const seed=route.name==="seed";
 let code="",old=base(seed),time=0;
 const tests:string[]=[];
 for(const [i,m] of route.ms.entries()){
   code+=`  let s${i} = run ${m.t-time} (${old}) in\n`;
   tests.push(m.tag==="address"?`index s${i}`:`code (${m.tag==="test"?"read":"Slots.read"} ${m.j} s${i})`);
   old=consume(m,"s"+i,seed);
   time=m.t+(m.tag==="address"?2:0);
 }
 const name=route.name;
 const fields=seed?"n a b":"n a b i prev";
 const ty=seed?"ℕ → Data → Data":"ℕ → Data → Data → ℕ → State";
 const piece=seed?`
abbrev seed : ${ty} → State
seed ${fields} =
${code}  run ${route.len-time} (${old})

abbrev body : ℕ → Data → Data → ℕ → State → State
body n a b i prev = ${rebuilt(r)}
`:"";
 return piece+`
abbrev pub ${name}View : ${ty} → List ℕ
${name}View ${fields} =
${code}  [ ${tests.join(", ")} ]
`;
}
if(import.meta.main){
 const r=rows.find(r=>r.id===process.argv[2])!;
 const rs=schedule(r);
 put("src/Look"+r.id+".antt",imports(r)+init(r)+rs.map(x=>unroll(r,x)).join("\n")+`
abbrev pub guards : ℕ → Data → Data → ℕ → State → List (List ℕ)
guards n a b i prev = [ ${rs.map(x=>x.name+"View n a b"+(x.name==="seed"?"":" i prev")).join(", ")} ]
`);
}

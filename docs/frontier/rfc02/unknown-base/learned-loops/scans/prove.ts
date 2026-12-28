// Write the proof of one loop. The normal forms only suggest where to cut. AnTT checks every number, address and decision again.
import {decode} from "./forms";
import {get,put,rows,type Row} from "./plan";
import {schedule,init,imports,base,read,consume,rebuilt,args,lapargs,type Route,type Mark} from "./trace";
const r=rows.find(r=>r.id===process.argv[2])!;
const routes=schedule(r);
const gs=get("g"+r.id).trim().split("prev. (")[1].split(" ∷ []) ∷ ").slice(0,-1).map(s=>s.replace(/^\(/,"").split(" ∷ "));
if(gs.length!==routes.length)throw Error("position: symbolic replay");
const kind=r.kind;
const rev=kind==="backward",find=rev||kind==="locate";
const unit=kind==="unit", lex=kind==="lex",ordered=kind==="ordered";
const left=rev?"(raw (a (n - suc i)))":"(raw (a i))",right=ordered||kind==="repeat"?"(raw (a (i - 1)))":kind==="alike"?"(raw (a 0))":r.sig.includes("b")?"(raw (b i))":"0";
const lt=`ltb (lifted 64 ${left}) (lifted 64 ${right})`;
const cmp=ordered?lt:unit?"false":`eqb ${left} ${right}`;
const positive=find||ordered||kind==="exists"||unit;
const done=unit||find?"unit":"(bool "+["alike","repeat","ordered","every","eq"].includes(kind)+")";
const hit=find?(rev?"(int (n - i))":"(int (suc i))"):unit?"unit":lex?`(bool (${lt}))`:"(bool "+["exists","ne"].includes(kind)+")";
const start=`(startState n a b)`,body=`(body n a b i prev)`,params="n a b i prev";
const h0=`(body n a b ${r.z} (seed n a b))`;
const ret=(s:string)=>`(returns ${start} ${s})`;
let text=imports(r)+`from openbase.Read use askLocal, ask, flag
from openbase.Scan use walk, result
from std.Option use Option, none
from julia.State use Ref
from openbase.Deep use frames

abbrev stamp : State → Option Ref × ℕ
stamp s = elim (frames s) [ f ∷ _ ↦ (f.method, f.pc) | _ ↦ (none, 0) ]

${init(r)}
abbrev cmp : Data → Data → ℕ → Bool
cmp a b i = ${cmp}
abbrev stop : Data → Data → ℕ → Bool
stop a b i = ${positive?"cmp a b i":"not (cmp a b i)"}
abbrev hit : Data → Data → ℕ → Val
hit a b i = ${hit}
abbrev done : Val
done = ${done}
`;
const natTy="ℕ → Data → Data";
const stateTy=natTy+" → ℕ → State";
function proof(route:Route,forms:string[]){
 const {name,ms,len}=route,seed=name==="seed",again=name==="again",exit=name.startsWith("hit");
 const entry=`(${base(seed)})`;
 const fields=seed?"n a b":params,decl=seed?args:lapargs;
 let s=entry,time=0,code="",defs="",pieces:string[]=[];
 const test=exit===positive;
 const c=`(cmp a b i)`;
 const answer=lex&&exit?`(bool ${name==="hit0"})`:exit?"(hit a b i)":"done";
 const v=`(${name} ${fields})`;
 function step(x:string,t:number,e:string){
   pieces.push(`chain ${s} ${x} ${v} (${t}, ${e})`);
   s=x;
 }
 for(const [j,m] of ms.entries()){
   const g=forms[j];
   if(m.tag!=="address"&&(g==="0"||g==="1"))continue;
   const pre="s"+j,post="u"+j;
   const block=`  let ${pre} = run ${m.t-time} ${s} in
  let ${post} = ${consume(m,pre,seed)} in
`;
   defs+=block;
   code+=block;
   step(pre,m.t-time,"refl");
   if(m.tag==="address"){
     const {buf,arr,idx}=read(m);
     const ix=seed?m.idx:idx;
     if(!/^[0-9nsuci+\- %()]+$/.test(g))throw Error("position: non-affine load");
     step(post,2,`take ${pre} ${buf} n ${arr} (${g}) ${ix} grind grind refl refl refl refl`);
     time=m.t+2;
   }else{
     const loc=m.tag==="test"?"use_fact":"choose";
     if(g.includes("a (n -")||g.includes("a i")||g.includes("b i")){
       const secondary=lex&&g.includes("9223372036854775808");
       const payload="("+decode(g)+")";
       code+=`  let e${j} : ${payload} ≡ flag ${!!m.v} = rw ${secondary?"extra":"eq"} refl in\n`;
       step(post,0,`${loc==="use_fact"?"ask":"askLocal"} ${pre} ${m.j} ${payload} refl ${!!m.v} e${j}`);
     }else{
       const normal=decode(g);
       const q=normal.match(/^cond (.+) 1 0$/)?.[1];
       if(!q)throw Error("position: nonconditional limit");
       step(post,0,`${loc} ${pre} ${m.j} (${q}) refl ${!!m.v} grind`);
     }
     time=m.t;
   }
 }
 const h=seed?`ltb ${r.z} n ≡ true`:again?"ltb (suc i) n ≡ true":exit?"ltb i n ≡ true":"n ≡ suc i";
 const extra=lex&&exit;
 const branch=seed?"":` → cmp a b i ≡ ${test}`+(extra?` → ${lt} ≡ ${name==="hit0"}`:"");
 text+=`
abbrev ${name} : ${seed?natTy:stateTy} → State
${name} ${fields} =
${defs}  run ${len-time} ${s}

pub ${name}Path : ${decl} → fits n ≡ true → ${h}${branch} →
  Reaches ${entry} ${v}
${name}Path ${fields} hn hx${seed?"":" eq"}${extra?" extra":""} =
${code}  ${pieces.join(" (\n  ")} (${len-time}, refl)${")".repeat(pieces.length-1)}
`;
 if(seed) text+=`
abbrev body : ${stateTy} → State
body ${params} = ${rebuilt(r)}

pub initial : ${args} → seed n a b ≡ ${h0}
initial n a b = ${rev?`let q : n ≡ n - 0 = omega in
  ap (λ x. ${rebuilt(r).replaceAll("(n - i)","x").replaceAll("prev","(seed n a b)")}) q`:"refl"}
`;
 if(seed)text+=`
pub owner : ${args} → stamp (seed n a b) ≡ (some (start ${r.owner}), ${r.pc})
owner n a b = refl
`;
 if(again){
   if(len<=time) throw Error("position: no back jump");
   text+=`
abbrev edge : ${stateTy} → State
edge ${fields} =
${defs}  run ${len-time-1} ${s}

pub recurrence : ${decl} → stamp (edge ${fields}) ≡ (some (start ${r.owner}), ${r.back})
recurrence ${fields} = refl

pub jumped : ${decl} → run 1 (edge ${fields}) ≡ ${v}
jumped ${fields} = refl
`;
 }
 if(!seed&&!again)text+=`
pub ${name}End : ${lapargs} → see ${v} ≡ ${ret(answer)}
${name}End ${params} = refl
`;
}
routes.forEach((p,i)=>proof(p,gs[i]));
const seed=`(seed n a b)`,again=`(again ${params})`;
const finish=(name:string,answer:string,e:string)=>`finish ${body} (${name} ${params}) ${ret(answer)}
    (${name}Path ${params} hn h ${e}) (0, ${name}End ${params})`;
const z=r.z;
const k=z?"(suc (suc k))":"(suc k)";
const goal=`Ends ${start} (predicted n a b)`;
const rule=`(stop a b) (hit a b) done`;
const next="(body n a b (suc i) (again n a b i prev))";
// Name the places that change before rewriting with them. If AnTT rewrote the whole state, it would unfold the world.
const reb=rebuilt(r).replaceAll(rev?"(n - i)":find?"(suc i)":"(suc (suc i))","ptr").replaceAll("(i - 1)","old").replaceAll(/\bi\b/g,"(suc i)").replaceAll("prev",again);
const ptr=rev?"(n - suc i)":find?"(suc (suc i))":"(suc (suc (suc i)))";
const addr=rev?"(n - i + 18446744073709551615)":find?"(suc i + 1)":"(suc (suc i) + 1)";
text+=`
pub back : ${lapargs} → fits n ≡ true → ltb (suc i) n ≡ true →
  ${again} ≡ ${next}
back ${params} hn h =
  let e : raw ${addr} ≡ ${ptr} = grind in
  let p : suc i - 1 ≡ i = omega in
  let at : ℕ → ℕ → State = λ ptr old. ${reb} in
  ap (λ j. at j i) e ∙ ap (at ${ptr}) (sym p)

mod _ ${args} (hn : fits n ≡ true) where
  pub advance : (i : ℕ) (prev : State) → ltb (suc i) n ≡ true → stop a b i ≡ false →
    Reaches ${body} ${next}
  advance i prev h e =
    let q : cmp a b i ≡ ${!positive} = ${positive?"e":"grind"} in
    let d = againPath ${params} hn h q in
    (d.0, d.1 ∙ back ${params} hn h)

  pub last : (i : ℕ) (prev : State) → n ≡ suc i → stop a b i ≡ false →
    Ends ${body} ${ret("done")}
  last i prev h e =
    let q : cmp a b i ≡ ${!positive} = ${positive?"e":"grind"} in
    ${finish("tail","done","q")}

  pub short : (i : ℕ) (prev : State) → ltb i n ≡ true → stop a b i ≡ true →
    Ends ${body} ${ret("(hit a b i)")}
  short i prev h e = ${unit?"grind":lex?`pick (${lt}) refl
    where
      pick : (x : Bool) → ${lt} ≡ x → Ends ${body} ${ret("(bool x)")}
      pick true ex =
        let q : cmp a b i ≡ false = grind in
        ${finish("hit0","(bool true)","q ex").replaceAll("\n","\n    ")}
      pick false ex =
        let q : cmp a b i ≡ false = grind in
        ${finish("hit1","(bool false)","q ex").replaceAll("\n","\n    ")}`:`
    let q : cmp a b i ≡ ${positive} = ${positive?"e":"grind"} in
    ${finish("hit0","(hit a b i)","q")}`}

  pub long : (k : ℕ) → n ≡ ${k} →
    Ends ${start} ${ret(`(result ${rule} (suc k) ${z})`)}
  long k e =
    let p = seedPath n a b hn grind in
    finish ${start} ${h0} ${ret(`(result ${rule} (suc k) ${z})`)}
      (p.0, p.1 ∙ initial n a b)
      (walk ${rule} n ${start} (body n a b) (again n a b)
        short last advance k ${z} ${seed} omega)

abbrev rest : ℕ → ℕ
rest zero = 0
rest (suc k) = ${z?"k":"suc k"}

abbrev pub predicted : ${natTy} → Answer
predicted n a b = ${ret(`(result ${rule} (rest n) ${z})`)}

pub correct : ${args} → fits n ≡ true → ${goal}
correct zero a b hn = (2300, refl)
${z?"correct (suc zero) a b hn = (2300, refl)\n":""}correct ${k} a b hn = long ${k} a b hn k refl
`;
text=text.replace(/(cmp|stop|hit) a b/g,"$1 n a b").replace(/(cmp|stop|hit) : Data/g,"$1 : ℕ → Data");
put("src/Cert"+r.id+".antt",text.replace(/ +\n/g,"\n"));

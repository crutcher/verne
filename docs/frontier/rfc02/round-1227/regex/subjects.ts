// Isolate compile and search in the same evaluator. Every row comes from a
// match_rc call in stacks.jl. No substitution of a host regular expression.
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from "node:fs";
import {project,antt,evaluator} from "../../evaluator/find";
import {pack} from "../../evaluator/pack";
const W=process.env.EVAL_WORK!, out=W+"/round2", root=out+"/subjects";
mkdirSync(root+"/src",{recursive:true});
const files=readdirSync(out).filter(x=>/^D[0-9]{4}\.queries$/.test(x)).sort();
const rows=files.flatMap(f=>readFileSync(out+"/"+f,"utf8").trim().split("\n").filter(Boolean));
if(files.length!==37||!rows.length) throw Error("incomplete profiles");
const bytes=(hex:string)=>"[ "+Array.from(Buffer.from(hex,"hex")).join(", ")+" ]";
const inputs=rows.map(r=>{
  const [p,c,s,o,m]=r.split("\t");
  if(!/^[0-9]+$/.test(c)||!/^[0-9]+$/.test(o)||!/^[0-9]+$/.test(m)) throw Error("bad query");
  return "("+bytes(p)+", "+c+", "+bytes(s)+", "+o+", "+m+")";
});
console.log(files.length,"programs",rows.length,"calls",new Set(inputs).size,"distinct queries");
writeFileSync(root+"/antt-project.json",project("timing",{julia:W+"/definition"}));
writeFileSync(root+"/src/Lib.antt","pub mod Replay\n");
const chunks:string[]=[];
for(let i=0;i<inputs.length;i+=40) chunks.push("run_all [ "+inputs.slice(i,i+40).join(", ")+" ]");
const twice=process.env.SINGLE_PARSE!=="1";
const src=[
"from Prim.Native.Nat use ℕ, ◌+◌, ◌*◌",
"from native.Bool use eqb",
"from std.Bool use cond",
"from std.List use List, [], ◌∷◌",
"from julia.State use Text",
"from julia.Lists use len",
"from julia.RxTokens use got, refuse",
"from julia.PCRE use compile, search",
"",
"abbrev Input : Type 0",
"Input = Text × ℕ × Text × ℕ × ℕ",
"abbrev slots : Text → ℕ → ℕ",
"slots pat c = elim (compile pat c) [ refuse why ↦ 0 | got p ↦ 2 * (1 + p.groups) ]",
"abbrev one : Input → ℕ",
"one (pat, c, s, i, opts) = elim (compile pat c) [",
"    refuse why ↦ 0",
"  | got p ↦ let n = "+(twice?"slots pat c":"2 * (1 + p.groups)")+" in cond (eqb n 0) 0 (elim (search p s i opts) [",
"      refuse why ↦ 0",
"    | got v ↦ cond (eqb v.0 4294967295) (cond (eqb (len v.1) 0) 1 0)",
"                    (cond (eqb (len v.1) n) 1 0)",
"    ])",
"  ]",
"abbrev run_all : List Input → ℕ",
"run_all [] = 0",
"run_all (s ∷ ss) = one s + run_all ss",
"abbrev pub result : ℕ",
"result = "+chunks.join(" + "),""
].join("\n");
writeFileSync(root+"/src/Replay.antt",src);
const base=root+"/batch";
const args=["-j","1","--process-memory","2GiB"];
const print=Bun.spawnSync(["timeout","112",antt(),"print",...args,"--standalone","src/Replay.antt","result"],
  {cwd:root,stdout:"pipe",stderr:"inherit"});
if(!print.success) {
  Bun.spawnSync(["timeout","112",antt(),"check",...args,"src"],{cwd:root,stderr:"inherit",stdout:"inherit"});
  throw Error("print");
}
writeFileSync(base+".core",print.stdout);
pack(base+".core","timing.Replay.result",base+".pack");
const times:number[]=[];
for(let i=0;i<3;i++){
  const result=Bun.spawnSync(["timeout","110",evaluator(),base+".pack","--disable=0"],{stdout:"pipe",stderr:"inherit"});
  const [count,t]=result.stdout.toString().trim().split("\n");
  if(!result.success || count!=="N"+rows.length || !t?.startsWith("T ")) throw Error(result.stdout.toString().slice(0,250));
  times.push(Number(t.split(" ")[2])/1e9);
}
console.log("Seconds without load",times);
writeFileSync(out+"/times.json",JSON.stringify({twice,programs:files.length,calls:rows.length,distinct:new Set(inputs).size,times})+"\n");

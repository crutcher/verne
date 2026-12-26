// Emit a closed input project, normalize the trace.
import {normal} from "./normal";
import {compare} from "./compare";
import {theorem} from "./theorem";
import {openSync, closeSync, readFileSync, mkdirSync, copyFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import * as find from "../evaluator/find";
import {capture,work} from "./capture";
import {readTrace} from "./trace";
import {Generate,native} from "./generate";

export const dir=work+"/project";
function command(argv:string[], output?:string) {
    const fd=output ? openSync(output,"w") : undefined;
    const r=Bun.spawnSync([find.antt(),...argv], {cwd:dir,stdout:fd??"pipe",stderr:"pipe"});
    if (argv.includes("--no-cache")) writeFileSync(work+(argv.at(-1)==="src/Through.antt"?"/through.log":"/proof.log"),r.stdout.toString()+r.stderr.toString());
    if (fd!==undefined) closeSync(fd);
    if (!r.success) throw Error((r.stdout?.toString()??"").slice(0,900)+"\n"+r.stderr.toString().slice(-2300));
}
function emit(name:string,data:string) {
    writeFileSync(dir+"/src/"+name+".antt",data);
}
function execute() {
    const out=work+"/report.txt";
    command(["nf","--whole","-j","1","--step-limit","1000000000000000","--process-memory","7GiB","src/Run.antt","report"],out);
    const result=normal(readFileSync(out,"utf8"));
    writeFileSync(work+"/actual.json",JSON.stringify(result));
    return result;
}
const base=Bun.argv.includes("--base");
const count=Number(Bun.argv.slice(2).find(x=>/^\d+$/.test(x))??387);
if (!Number.isSafeInteger(count) || count<1 || count>387 || base && count!==387) throw Error("expected 1 to 387, or --base");
if (!Bun.argv.includes("--reuse")) await capture(base);
const {initial,forms,scopes}=await readTrace();
const g=new Generate();
await g.initial(initial);
mkdirSync(dir+"/src",{recursive:true});
writeFileSync(dir+"/antt-project.json",find.project("cold",{julia:resolve(import.meta.dir,"../definition")}));
for(const name of ["Data","Hooks","Lower","Loader"]) copyFileSync(import.meta.dir+"/"+name+".antt",dir+"/src/"+name+".antt");
const mods=["Data","Hooks","Lower","Loader","Seed","Run"];
emit("Seed",g.source());
g.chunks=[];
const terms=forms.slice(0,count).map((f,i)=>g.form(f,i+1));
if (base) {
    const more=await readTrace(true);
    terms.push(g.post_boot());
    forms.push({file:"setup",line:3,mod:"Main",expr:["post"],thunks:[],bindings:more.initial,methods:[],includes:[],scopes:more.scopes});
    const add=(f:typeof forms[number])=>{
        forms.push(f);
        terms.push(g.form(f,forms.length));
    };
    for (const f of more.forms) {
        if (!f.includes.length) { add(f); continue; }
        add({...f,refresh:undefined,bindings:[],methods:[],scopes:[]});
        for(const child of f.includes) add(child);
        add({...f,expr:["close"],includes:[]});
    }
}
const input=g.rows("input","B.Form",terms);
emit("Run",g.source().replace("use cold.Data","use cold.Seed as Seed\nuse cold.Data")+
    "\nabbrev pub forms : List B.Form\nforms = "+input+
    "\nabbrev pub report : S.Defs × List B.Entry\nreport = (Seed.initial.defs, B.trace 5000 forms (B.start_at Seed.initial))\n");
emit("Lib",mods.map(m=>"pub mod "+m+"\n").join(""));
command(["check","-j","1","--process-memory","4GiB","src/Run.antt"]);
const [defs,rows]=execute();
await native(defs);
const {lines,diffs,unexplained,boot,end}=compare(initial,forms,defs,rows,scopes);
writeFileSync(work+"/steps.tsv",lines.join("\n")+"\n");
writeFileSync(work+"/diffs.tsv",diffs.join("\n")+"\n");
writeFileSync(work+"/end.tsv",end.join("\n")+"\n");
if (boot.length) writeFileSync(work+"/boot.tsv",boot.join("\n")+"\n");
if (lines.length!==terms.length+2 || unexplained)
    throw Error((lines.length-2)+" of "+terms.length+" forms completed, "+unexplained+" unexplained differences");
if (diffs.length>1) console.log("explained difference in Core.Vararg.T, see diffs.tsv");
if (Bun.argv.includes("--prove")) {
    const checks = [["Theorem",count]] as [string,number][];
    if(base) checks.push(["Through",rows.length]);
    for(const [name,n] of checks) emit(name,theorem(rows.slice(0,n)));
    emit("Lib",[...mods,...checks.map(([name])=>name)].map(m=>"pub mod "+m+"\n").join(""));
    for(const [name,n] of checks) {
        command(["check","--no-cache","-j","1","--step-limit","1000000000000000",
            "--process-memory",name==="Through"?"8GiB":"4GiB","src/"+name+".antt"]);
        console.log("checked cold."+name+".cold_load for",n,"trace entries");
    }
}

// Emit a closed input project, normalize the trace.
import {normal} from "./normal";
import {compare,implicit_names} from "./compare";
import {theorem} from "./theorem";
import {openSync, closeSync, readFileSync, mkdirSync, copyFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import * as find from "../evaluator/find";
import {capture,driver,work,type Then} from "./capture";
import {readTrace} from "./trace";
import {Generate,native} from "./generate";

export const dir=work+"/project";
function command(argv:string[], output?:string) {
    const fd=output ? openSync(output,"w") : undefined;
    const r=Bun.spawnSync([find.antt(),...argv], {cwd:dir,stdout:fd??"pipe",stderr:"pipe"});
    if (argv.includes("--no-cache")) writeFileSync(work+(argv.at(-1)==="src/Theorem.antt"?"/proof.log":"/through.log"),r.stdout.toString()+r.stderr.toString());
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
const then:Then=Bun.argv.includes("--base") ? "base" : Bun.argv.includes("--calls") ? "calls" : undefined;
const count=Number(Bun.argv.slice(2).find(x=>/^\d+$/.test(x))??387);
if (!Number.isSafeInteger(count) || count<1 || count>387 || then && count!==387) throw Error("expected 1 to 387, or --base, or --calls");
if (!Bun.argv.includes("--reuse")) await capture(then);
const {initial,forms,scopes}=await readTrace();
const g=new Generate();
await g.initial(initial);
mkdirSync(dir+"/src",{recursive:true});
writeFileSync(dir+"/antt-project.json",find.project("cold",{julia:resolve(import.meta.dir,"../definition")}));
const loader=["Data","Hooks","Lower","Loader","Cuts"];
for(const name of loader) copyFileSync(import.meta.dir+"/"+name+".antt",dir+"/src/"+name+".antt");
const mods=[...loader,"Seed","Run"];
emit("Seed",g.source());
g.chunks=[];
const terms=forms.slice(0,count).map((f,i)=>g.form(f,i+1));
if (then) {
    const more=await readTrace(then);
    terms.push(g.post_boot(driver(then),then==="base"));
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
// After boot.jl, and at the end, rc1's implicit imports are asked of the definition.
const ends=count<387 ? [] : [387,...(then ? [terms.length] : [])];
const asked=ends.map(k=>"B.implicit Seed.initial.defs "+k+" loaded "+g.names("names"+k+"_",implicit_names(forms[k-1]!)));
emit("Run",g.source().replace("use cold.Data","use cold.Seed as Seed\nuse cold.Data")+
    "\nabbrev pub forms : List B.Form\nforms = "+input+
    "\nabbrev pub report : S.Defs × List B.Entry × List (List (ℕ × Option S.Val))\nreport = let loaded = B.walk 5000 forms 0 0 [] (B.start_at Seed.initial) in\n  (Seed.initial.defs, loaded.1, "+
    (asked.length ? "[ "+asked.join(",\n    ")+" ]" : "[]")+")\n");
emit("Lib",mods.map(m=>"pub mod "+m+"\n").join(""));
// A reused project can also contain the previous run's generated proof.
for(const name of ["Cuts","Run"]) command(["check","-j","1","--process-memory","4GiB","src/"+name+".antt"]);
const [defs,rows,answers]=execute();
await native(defs);
const {lines,diffs,unexplained,boot,end}=compare(initial,forms,defs,rows,scopes,answers.slice());
writeFileSync(work+"/steps.tsv",lines.join("\n")+"\n");
writeFileSync(work+"/diffs.tsv",diffs.join("\n")+"\n");
writeFileSync(work+"/end.tsv",end.join("\n")+"\n");
if (boot.length) writeFileSync(work+"/boot.tsv",boot.join("\n")+"\n");
if (lines.length!==terms.length+2 || unexplained)
    throw Error((lines.length-2)+" of "+terms.length+" forms completed, "+unexplained+" unexplained differences");
if (diffs.length>1) console.log("explained difference in Core.Vararg.T, see diffs.tsv");
if (Bun.argv.includes("--prove")) {
    const checks = [["Theorem",count]] as [string,number][];
    if(then) checks.push([then==="base" ? "Through" : "Called",rows.length]);
    for(const [name,n] of checks) emit(name,theorem(defs,rows.slice(0,n)));
    emit("Lib",[...mods,...checks.map(([name])=>name)].map(m=>"pub mod "+m+"\n").join(""));
    for(const [name,n] of checks) {
        command(["check","--no-cache","-j","1","--step-limit","1000000000000000",
            "--process-memory",name==="Theorem"?"4GiB":"8GiB","src/"+name+".antt"]);
        console.log("checked cold."+name+".cold_load for",n,"trace entries");
    }
}

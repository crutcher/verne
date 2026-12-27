// From this directory. Every command is serial. Logs and generated
// AnTT files stay in the caller's scratch directory.
import {strict as assert} from "node:assert"
import {existsSync, readFileSync, writeFileSync} from "node:fs"
const root=process.env.EVAL_WORK
assert(root?.startsWith("/"),"Set EVAL_WORK to an absolute scratch directory")
const cold=Bun.argv.includes("--cold")
const scorer=["Blocked","Reach","Miss","Double"]
function run(label:string,cmd:string[],cwd=".",proof=false){
    const start=performance.now()
    const env={...process.env,OPENBLAS_NUM_THREADS:"1",JULIA_NUM_GC_THREADS:"1"}
    const r=Bun.spawnSync(["timeout","-k","2s","108s",...cmd],{cwd,env})
    const log=r.stdout.toString()+r.stderr.toString()
    if(proof) writeFileSync(cwd+"/check.log",log)
    if(r.exitCode!==0) throw Error(label+" failed\n"+log.slice(0,1400))
    if(proof){
        assert.match(log,/1 library checked together: .* 0 not,/)
        if(cold){
            for(const m of ["Certificate","All","Kernel","Restore","Table","Bytes"])
                assert(log.split("\n").some(line=>line.startsWith("src/"+m+".antt: ")&&line.includes("0 rejected, 0 with holes")))
            assert(!log.includes("ON TRUST"))
        }
    }
    console.log(label,((performance.now()-start)/1000).toFixed(3)+"s",
        proof ? log.trim().split("\n").at(-1) : log.trim())
}
function price(dir:string,group:string,names:string[]) {
    let same=0, fresh=0, gone=0
    const count=(file:string)=>readFileSync(file,"utf8").split("\n").length-1
    for(const name of names){
        const file=name+".antt", before="../src/"+file, after=dir+"/src/"+file
        if(!existsSync(before)){fresh+=count(after);continue}
        const r=Bun.spawnSync(["diff","--minimal","--unchanged-line-format=",
            "--old-line-format=-","--new-line-format=+",before,after])
        assert(r.exitCode===0 || r.exitCode===1)
        const delta=r.stdout.toString(), added=delta.split("+").length-1
        same+=count(after)-added
        fresh+=added
        gone+=delta.length-added
    }
    console.log(group,{same,fresh,gone})
}
run("Confirm exp graph",["bun","extract.ts"],"..")
run("Capture exp2 and test",["bun","capture.ts"])
for(const method of ["exp2","exp"]){
    const dir=root+(method==="exp2"?"/second":"/again")
    run(method+" proposal",["bun","port.ts",method])
    run(method+" AnTT",["antt","check",
        ...(cold?["--no-cache"]:[]),"-j","1","--process-memory","4GiB","src"],dir,true)
    if(method==="exp2"){
        const mods=readFileSync(dir+"/src/Lib.antt","utf8").trim().split("\n").map(x=>x.split(" ")[2])
        const machine=["Bytes","Machine","Link","Certificate"]
        const data=["Typed","Words","Image","Original",...scorer,...machine]
        price(dir,"Arithmetic and typed link",mods.filter(x=>!data.includes(x)))
        price(dir,"From bytes",machine)
        price(dir,"Challenges",scorer)
    }
}
const pinned=[(process.env.JULIAS ?? "/opt") + "/julia-1.14.0-rc2/bin/julia","-O1","--startup-file=no",
    "--threads=1","-C","x86-64"]
run("Gradual search",[...pinned,"find.jl"])
run("Floating-point flags",[...pinned,"flags.jl"])

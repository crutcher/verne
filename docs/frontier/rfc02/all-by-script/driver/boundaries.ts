// Check the run boundary and driver on two images from examples/collect.ts.
import {mkdtempSync,readFileSync,writeFileSync} from "node:fs"
import {strict as assert} from "node:assert"
import {resolve} from "node:path"

const work=process.env.EVAL_WORK!
if(!work)throw Error("Set EVAL_WORK")
const dir=mkdtempSync(work+"/prefix-")
const read=(f:string)=>JSON.parse(readFileSync(f,"utf8"))
const first=read(work+"/programs/First.t001.json")
let n=0
function check(row:typeof first,budget:number,reason:string){
    const path=dir+"/"+(++n), end=path+".end"
    writeFileSync(path,JSON.stringify(row))
    const p=Bun.spawnSync([process.execPath,resolve(import.meta.dir,"check.ts"),
        "--budget",String(budget),"--dump",end,path],{stderr:"inherit"})
    assert(p.success)
    const [,moves,why]=p.stdout.toString().split("\n")[1]!.split("\t")
    assert.equal(why,reason)
    if(why=="budget")assert.equal(Number(moves),budget)
    return read(end)
}
assert.equal(first.moves,2)
const done=check(first,2,"over")
assert.equal(JSON.stringify(check(first,0,"budget").state),JSON.stringify(first.state))
const step=check(first,1,"budget")
assert.equal(JSON.stringify(step.state),JSON.stringify(read(work+"/programs/First.t001.after1.json").state))
assert.equal(JSON.stringify(check(step,2,"over").state),JSON.stringify(done.state))
assert.equal(JSON.stringify(check(done,0,"over").state),JSON.stringify(done.state))
// A missing thread consumes a move with no change. Now use one explicit
// quiet input and one move supplied by the default at end of log.
const quiet={ctor:"julia.State.quiet",args:[]}
const logged={...first,moves:3,log:[[100,quiet],[0,quiet]]}
const paused=check(logged,1,"budget")
assert.equal(JSON.stringify(paused.state),JSON.stringify(first.state))
assert.deepEqual(paused.log,logged.log.slice(1))
assert.equal(JSON.stringify(check(paused,2,"over").state),JSON.stringify(done.state))
// Retrying an uncovered move must leave the entire state unchanged.
const words=read(work+"/programs/Words.t006.json")
const stop=check(words,words.moves+1,"uncovered")
const again=check({...stop,log:[[0,quiet]]},1,"uncovered")
assert.equal(again.moves,stop.moves)
assert.equal(again.log.length,1)
assert.equal(JSON.stringify(stop.state),JSON.stringify(again.state))
console.log("Zero budget, pause, resume, exact end, log, defaults and refusal agree.")

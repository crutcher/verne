// Connect the displayed bodies to the extra checks in the same project.
import { antt, index, read, write } from "./stage"
import { schedule } from "./schedule"
import { controls } from "./controls"
import { lower, decode } from "./lower"

export function more(dir:string) {
    const displays = controls(dir)
    const call = read(import.meta.dir+"/call.jl")
    const methods = {
        increment: lower("f"),
        wrapper: decode("wrapper",call,"",displays.wrapper,"g",2,call.indexOf("g(x)")),
        loop: decode("loop","","",displays.loop,"v",2,0),
        readAt: decode("readAt","","",displays.read,"r",3,0),
    }
    const header = `from std.Bool use false
from std.List use [], ◌∷◌
from std.Option use some
from Rattle.base.specs use int, nothing
use Rattle.ir.specs as ir`
    write(dir+"/src/Bodies.antt",header+"\n\n"+Object.entries(methods).map(([k,m])=>
        m.definition.replaceAll("method",k)).join("\n\n")+"\n")
    for (const name of ["Linear","Calls","Tuple","Index"])
        write(dir+"/src/"+name+".antt",read(import.meta.dir+"/"+name+".antt"))
    index(dir)
    antt(dir,"check","src")
    write(dir+"/tuple.nf",antt(dir,"nf","--whole","src/Tuple.antt","snapshots")+"\n")
    schedule(dir,read(dir+"/tuple.nf").trim())
    index(dir)
    antt(dir,"check","src/Loop.antt")
}
if (import.meta.main) more(process.argv[2])

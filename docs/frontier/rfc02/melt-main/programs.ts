// Keep each complete file, so the host can run the same bytes with
// either root and the session observer can pause them at each turn.
import {read, write} from "./stage"
import {driver} from "./controls"

const load = (file:string) => read(import.meta.dir+"/"+file+".jl")
export function programs(dir:string, vector:boolean) {
    const methods = load("f")+load("sum")+load("loop")
    const triple = (items:string) => vector ? "Any["+items+"]" : "("+items+")"
    const cases = [
        ["plain", methods+`println(f(41))
println(s(5))
println(v(${triple("1, 2, 3")}))
`, "42\n15\n6\n"],
        ["extra", `mutable struct Box
    value
end
box = Box(33)
g(x) = x + 2
answer = g(2)
`+methods+`println(f(answer))
println(s(0))
println(v(${triple("9, 0, -2")}))
`, "5\n0\n7\n"],
        ["nested", `a(x) = f(x)
b(x) = s(x)
c(x) = v(x)
`+methods+`struct More
    value
end
other = More(7)
println(a(-1))
println(b(8))
println(c(${triple("3, 4, 5")}))
`, "0\n36\n12\n"],
    ]
    return cases.map(([name,src,want])=>{
        const path = dir+"/"+name
        write(path+".jl",src)
        for (const flags of [[],["--machine"]]) {
            const r = Bun.spawnSync([process.env.EVAL_WORK+"/verne",...flags,path+".jl"])
            if (!r.success || r.stderr.length || r.stdout.toString()!==want)
                throw Error(name+" "+flags+" "+r.exitCode+" "+r.stdout+" "+r.stderr)
        }
        const trace = driver("session",read(path+".jl"),path+".jl")
        write(path+".session",trace)
        const output = [...trace.matchAll(/^write 1 ([a-f0-9]+)$/gmi)].map(m=>Buffer.from(m[1],"hex").toString()).join("")
        if (output!==want || !trace.endsWith("exit 0\n") || /^write (?!1 |2 $)/m.test(trace))
            throw Error("Wrong session outcome in "+path)
        return {name,trace}
    })
}
if (import.meta.main) programs(process.env.EVAL_WORK!,process.argv.includes("--vector"))

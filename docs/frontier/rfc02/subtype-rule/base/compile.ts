// Write one explicit theorem for each inclusion. No oracle file is read.
import { readFileSync } from "node:fs"
import { certify, legend } from "./positive.ts"
import type { World } from "./cover.ts"

const [dir, project, name] = Bun.argv.slice(2)
function lines(file: string) {
    return readFileSync(dir + "/" + file,"utf8").trimEnd().split("\n")
}
const world: World = new Map(lines("parents.tsv").map(row => {
    const [key, abs, t] = row.split("\t")
    return [key,{abstract:abs === "true",parent:JSON.parse(t)}]
}))
const records = lines("certificates.jsonl").map(s=>JSON.parse(s))
const declarations: string[] = []
for (const p of records) {
    if (p.result === "no") continue
    const id = name.toLowerCase()+p.idx+p.direction
    const result = certify(world,id,p.a,p.b)
    if (result.theorem) {
        declarations.push(result.theorem)
        if (p.result !== "yes") console.log(id,"new cover")
        p.result = "yes"
    } else {
        console.log(id,p.result,result.issue)
        p.result = "open"
        p.issue = result.issue
    }
}
const source = declarations.join("\n")
const libs = [
    ["Prim.Native.Nat","ℕ"], ["std.List","[], ◌∷◌, List"], ["std.Logic","inl, inr"],
    ["std.Path","ap, refl"], ["subtyping.Rule","Arg, Sub"],
    ["subtyping.Cover","World, Final, Into, AnyP, Object, Alt, Bind, Done, Next, Nested, All, Sized, size, each, stop, push, one, split"]
]
const imports = libs.flatMap(([mod,ns])=>{
    const used = ns.split(", ").filter(n=>n==="◌∷◌" ? source.includes("[ ") : n==="[]" ? source.includes("[]") : new RegExp("(?<![a-zA-Z])"+n+"(?![a-zA-Z])").test(source))
    return used.length ? ["from "+mod+" use "+used.join(", ")] : []
})
await Bun.write(project+"/src/"+name+".antt",imports.join("\n")+"\n\n"+source)
await Bun.write(dir+"/symbols.tsv",legend())
await Bun.write(dir+"/decisions.jsonl",records.map(o=>JSON.stringify(o)).join("\n")+"\n")
console.log(name,declarations.length,"theorems")

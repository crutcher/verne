import { readFileSync } from "node:fs"
import { Cover, type World } from "./cover.ts"
const dir = Bun.argv[2]
const world: World = new Map(readFileSync(dir+"/parents.tsv","utf8").trimEnd().split("\n")
    .map(line => {
        const [name, abs, p] = line.split("\t")
        return [name, {abstract: abs === "true", parent: JSON.parse(p)}]
    }))
const [a,b] = readFileSync(dir+"/scope.txt","utf8").trimEnd().split("\n").map(s => JSON.parse(s))
const result = new Cover(world).check(a,b)
console.log("nested element binders",result.status)
if (Bun.argv.includes("--trace")) console.log(result.trace.join("\n"))
if (result.status === "cover") throw Error("captured a variable from the element type")

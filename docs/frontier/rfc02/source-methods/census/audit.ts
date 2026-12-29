// Additional certificates after the fixed draw. Use an existing staged
// tree to keep the census, generated types and pinned sources identical.
import {readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync} from "node:fs"
import {certify} from "./inputs"
import {basename, join} from "node:path"

const [stage, dst] = Bun.argv.slice(2)
const root = join(stage, "census")
const projects = readdirSync(stage).filter(p => p.startsWith("proof-"))
if (projects.length !== 1) throw Error("Supply a directory staged by run.sh --sample")
const project = join(stage, projects[0])
mkdirSync(dst)
cpSync(join(project, "src"), join(dst, "src"), {recursive: true})
cpSync(join(project, "antt-project.json"), join(dst, "antt-project.json"))
const table = (file: string) => readFileSync(join(root, file), "utf8").trim().split("\n")
const sampled = new Set(table("sample.tsv").map(row => row.split("\t")[0]))
const known = new Set(table("tests/conformance/run/known_differences.txt")
    .filter(row => row.startsWith("tests/")).map(row => row.split(" ")[0]))
const all = table("expanded-count.tsv").map(row => row.split("\t"))
    .filter(([,status]) => ["finish", "throw", "lowering"].includes(status))
    .filter(([path]) => !known.has(path) && !sampled.has(basename(path)))
const large = all.filter(([path]) => readFileSync(join(root, path)).length > 4096)
const deep = all.filter(([path]) => basename(path) === "deep_recursion.jl")
const rows = all.filter(row => !large.includes(row) && !deep.includes(row))
const manifest = certify(root, dst, rows, "Audit", 10, 4250)
const groups = new Set(manifest.map(line => line.split("\t")[2]))
writeFileSync(join(dst, "manifest.tsv"), manifest.join("\n") + "\n")
writeFileSync(join(dst, "groups"), Array.from(groups).join("\n") + "\n")
console.log(groups.size + " modules for " + manifest.length + " files")
for (const [path] of large) console.log("Over 4096 bytes: " + path)
for (const [path] of deep) console.log("50,000 recursive calls: " + path)

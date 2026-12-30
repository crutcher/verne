// Reuse the original specialization and snapshot probes for exp2.
// All generated files go to the working directory, never over the exp proof.
import {strict as assert} from "node:assert"
import {mkdirSync, readFileSync, writeFileSync} from "node:fs"
import {julia, project, run as start, work} from "../setup.ts"

process.chdir(import.meta.dir)
const w = work() + "/second"
mkdirSync(w + "/src", {recursive:true})
const read = (name:string) => readFileSync("../"+name,"utf8")
const save = (name:string, text:string) => writeFileSync(w+"/"+name,text)
save("antt-project.json",project())
const run = (cmd:string[]) => start(cmd, {cwd:w, warn:true})
save("typed.jl",read("typed.jl").replaceAll("Base.exp,", "Base.exp2,"))
save("extract.ts",read("extract.ts"))
save("setup.ts",read("setup.ts"))
console.log(run(["bun","extract.ts","--write"]).trim())
assert.equal(read("src/Words.antt"),readFileSync(w+"/src/Words.antt","utf8"))
const probe = read("bytes/snapshot.jl").split("n, table, lits =")[0]
    .replace("VERSION in (v\"1.14.0-rc1\", v\"1.14.0-rc2\")","VERSION == v\"1.14.0-rc2\"")
    .replaceAll(/\bexp\b/g,"exp2").replace("call_exp(0x1p-53) === nextfloat(1.0)","call_exp(1.0) === 2.0")
const body = read("bytes/snapshot.jl").split("words = reinterpret")[1].split("# Reuse")[0]
save("capture.jl",probe+`
n, table, lits, expected = if ARGS[1] == "sample"
    352, 47883536, [47862224,47861744,47861848,47861320,47863200,47861584,47863320,
        47862968,47869200,47869192,47861000,47860856,47860992,47862840,47862296], 0x000ff07496509b90
else
    320, 48183952, [48162640,48162160,48162264,48161736,48163616,48162000,48163736,
        48163384,48169616,48169608,48161416,48161272,48161408,48163256,48162712], 0x000ff07496509b91
end
@assert reinterpret(UInt64,call_exp(reinterpret(Float64,0xc08ff00b3c00164e))) == expected
words = reinterpret`+body+"\n"+readFileSync("grid.jl","utf8"))
let images = read("src/Image.antt").split("abbrev pub rc1")[0]
    .replace("Three snapshots of Julia's exp","Two snapshots of Julia's exp2")
for(const name of ["sample","host"]){
    const image = run([...julia(name==="sample" ? "rc2" : "host"),"capture.jl",name])
    images+="abbrev pub "+name+" : Image\n"+image+"\n"
    console.log("Captured",name,"with 15 literal words and the same 256 table words")
}
images=images.trimEnd()+"\n"
assert.equal(images,readFileSync("src/Image.antt","utf8"),"Loaded methods changed")
save("src/Image.antt",images)

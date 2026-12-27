// Standalone AnTT has no generated Rattle namespace. Assemble just the imports
// of Session from the local Git snapshot, following rfc02/melt-main/stage.ts.
// Keep spec bodies byte for byte. Only the module tree and types are supplied.
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from "node:fs"
import {dirname, resolve} from "node:path"
import {declarations, types} from "../../fast-paths/types.ts"

const root = resolve(import.meta.dir, "../../../../..")
const commit = "512cc8b03a8a2ff81cb844e4fef67caceb0b9ff3"
const rattle = process.env.RATTLE ?? resolve(process.env.HOME!, "src/crutcher/rattle")
const logic = resolve(rattle, "rattle/logic")
const lib = resolve(rattle, "antt/lib")
if (!process.env.EVAL_WORK || !process.argv[2]) throw Error("Set EVAL_WORK and pass the image directory")
const dir = mkdtempSync(resolve(process.env.EVAL_WORK, "call-"))
const src = dir + "/Rattle/src/"
const read = (file: string) => readFileSync(file, "utf8")
function put(file: string, body: string) {
    mkdirSync(dirname(file), {recursive: true})
    writeFileSync(file, body)
}
function index(name: string, parts: string[]) {
    put(src + name + ".antt", parts.map(x => "pub mod " + x + "\n").join(""))
}
const paths = ["rattle/facts", "rattle/show", "math/nat", "math/bigint", "math/bigfloat",
    "util/numtext", "util/utf8", "util/unicode", "util/normalize",
    ..."semantics base lexer syntax ast types ir dispatch xir eval lower platform cli".split(" ").map(x => "verne/" + x)]
const pack = Bun.spawnSync(["git", "archive", commit, ...paths.map(x => "crates/" + x)],
    {cwd: root, stdout: "pipe", stderr: "inherit"})
if (!pack.success || !Bun.spawnSync(["tar", "-x", "-C", dir], {stdin: pack.stdout, stderr: "inherit"}).success)
    throw Error("Cannot stage " + commit)
if (read(dir + "/crates/verne/eval/specs/EvalIr.antt") !== read(import.meta.dir + "/given/EvalIr.antt"))
    throw Error("Evaluator source changed")

const mounts: Record<string,string> = {
    std: lib, native: lib + "/native", text: lib + "/native-text",
    RattleGenerated: logic + "/generated", RattleSep: logic + "/sep",
}
for (const [key, path] of Object.entries<string>(JSON.parse(read(logic + "/generated/antt-project.json")).mounts))
    mounts[key] = resolve(logic, "generated", path)
function project(name: string, folder: string) {
    put(folder + "/antt-project.json", JSON.stringify({name, mounts, "native-extensions": ["nat","char","string"]}) + "\n")
}
project("Rattle", dir + "/Rattle")
mounts.Rattle = dir + "/Rattle"
mounts.julia = resolve(root, "docs/frontier/rfc02/definition")
project("own", dir)
index("Lib", ["core", "std", ...paths.map(x => x.split("/")[1]!)])
for (const [name, children] of [["core", ["Numbers","Lemmas","Sequences","Unsafe"]], ["std", ["System"]]] as const) {
    index(name, ["specs"])
    index(name + "/specs", [...children])
    for (const child of children) for (const suffix of [".antt", ""]) {
        const path = name + "/specs/" + child + suffix
        const from = rattle + "/rattle/library/" + path
        if (existsSync(from)) cpSync(from, src + path, {recursive: true})
    }
}
const needed: typeof types = {
    ...types, semantics: {lib: "Limits"}, normalize: {tables:"*"},
    dispatch: {lib: "Dispatched Hit Cache SLOTS"},
    bigint: {lib:"Division"}, bigfloat: {lib:"Mode Class"}, numtext: {lib:"ParseError IntError FloatError WriteError"},
    types: {...types.types, build_ids: "MODULE_BASE MODULE_CORE MODULE_MAIN",
        genv: "Opened", gspecific: "Side PSide PList Shape TupView", named: "Named",
        gstore: "GArg GNode Check Rewrite", templates: "Instance", structs: "Var", gsets: "Put Verdict", gunion: "Up Key", gsettle: "Settle"},
    syntax: {...types.syntax, stream: types.syntax!.stream + " Ctx Dotted", parser: "OpTest After CallState BracketsState StrState"},
    eval: {...types.eval, base_names: "*"}, lower: {prelude_text:"*"}, cli: {session:"Effect"},
}
// Types beyond the small declaration reader's grammar. Check the input shape
// before adding the corresponding declaration to the generated namespace.
function extra(name: string, base: string, decl: string) {
    function fields(file: string, kind: string, expected: string) {
        const s = read(base + "/src/" + file + ".rt").replace(/\/\/[^\n]*/g,"")
        const part = s.split("pub " + kind + " {")[1]?.split("}")[0]
        if (part?.replace(/\s/g,"") !== expected) throw Error("Check " + kind)
    }
    if (name === "numtext") {
        const n = read(base + "/src/lib.rt").match(/pub const PAD_LIMIT: u64 = (\d+);/)![1]
        return decl + "\nabbrev pub PAD_LIMIT : ℕ\nPAD_LIMIT = " + n + "\n"
    }
    if (name === "types") {
        fields("structs", "struct TypeName", "pubname:Vec<u8>,pubvars:Vec<Vec<u8>>,pubbounds:Vec<(u32,u32)>,pubsup:u32,pubmutable:bool,pubfields:Vec<Vec<u8>>,pubftypes:Vec<u32>,")
        return decl + `
pub record structs-TypeName : Type 0 where
  pub name : List ℕ
  pub vars : List (List ℕ)
  pub bounds : List (ℕ × ℕ)
  pub sup : ℕ
  pub mutable : Bool
  pub fields : List (List ℕ)
  pub ftypes : List ℕ
`
    }
    if (name === "dispatch") {
        fields("lib", "struct Entry", "pubsig:TyRef,pubmethod:u32,pubmin:u64,pubmax:Option<u64>,")
        return "from Rattle.base.specs use TyRef\n" + decl + `
pub record Entry : Type 0 where
  pub sig : TyRef
  pub method : ℕ
  pub min : ℕ
  pub max : Option ℕ
`
    }
    if (name === "syntax") {
        fields("literal", "enum Value", "None,Int(bool,IntLiteral),Float(bool,bool,Scaled),")
        return decl + `
pub data literal-Value (A B : Type 0) : Type 0 where
  None : literal-Value A B
  Int : Bool → A → literal-Value A B
  Float : Bool → Bool → B → literal-Value A B
`
    }
    return decl
}
for (const path of paths) {
    const name = path.split("/")[1]!, base = dir + "/crates/" + path, items = needed[name]
    index(name, items ? ["types", "specs"] : ["specs"])
    if (items) put(src + name + "/types.antt", extra(name, base, declarations(name, base, items)))
    cpSync(base + "/specs", src + name + "/specs", {recursive:true})
    if (existsSync(base + "/lemmas")) cpSync(base + "/lemmas", src + name + "/specs/Lemmas", {recursive:true})
}
// Other experiments can reuse just the pinned evaluator specifications.
if (process.argv[2] === "--specs") {
    console.log(dir)
    process.exit(0)
}
cpSync(import.meta.dir + "/src", dir + "/src", {recursive:true})
cpSync(root + "/docs/frontier/rfc02/from-text/src/Open.antt", dir + "/src/Open.antt")
cpSync(root + "/docs/frontier/rfc02/evaluator/theorem/Claim.antt", dir + "/src/Claim.antt")
const images = resolve(process.argv[2])
const program = read(import.meta.dir + "/calls.jl")
const prefix = program.split("\n").slice(0, 3).join("\n") + "\n"
const file = read(dir + "/src/File.antt")
if (read(images + "/calls.jl") !== program || read(images + "/single.jl") !== prefix + "t001() = via(false)\n")
    throw Error("Export inputs differ from the expected probes")
if (!file.includes("methods = bytes " + JSON.stringify(program) + "\n"))
    throw Error("Check the file bytes against calls.jl")
for (const name of ["CallsImage", "SingleImage"])
    cpSync(images + "/" + name + ".antt", dir + "/src/" + name + ".antt")
console.log(dir)

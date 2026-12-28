// bun docs/frontier/rfc02/round-1227/verne-and-definition/round4/target.ts DIR, with an empty absolute scratch directory.
// Stage the yardstick's CLI specs from local Git. As in ../stage.ts,
// standalone AnTT needs the module tree and the types Rattle would generate.
import {cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from "node:fs"
import {dirname, isAbsolute, resolve} from "node:path"
import {declarations, types} from "../../../fast-paths/types.ts"

const dir = process.argv[2]
if (!dir || !isAbsolute(dir) || readdirSync(dir).length) throw Error("Expected an empty absolute scratch directory")
const root = resolve(import.meta.dir, "../../..")
const commit = "fd2e374bf0a51a57b5288b0cd3c0347822bdf992"
const rattle = process.env.RATTLE ?? resolve(process.env.HOME!, "src/crutcher/rattle")
const logic = resolve(rattle, "rattle/logic")
const src = dir + "/Rattle/src/"
const read = (path: string) => readFileSync(path, "utf8")
function put(path: string, text: string) {
    mkdirSync(dirname(path), {recursive:true})
    writeFileSync(path, text)
}
function index(path: string, names: string[]) {
    put(path + ".antt", names.map(name => "pub mod " + name + "\n").join(""))
}

const paths = ["rattle/facts", "rattle/show", "math/nat", "math/bigint", "math/bigfloat",
    "util/numtext", "util/utf8", "util/unicode", "util/normalize",
    ..."semantics base lexer syntax ast types ir dispatch xir eval lower cli".split(" ").map(name => "verne/" + name)]
const pack = Bun.spawnSync(["git", "archive", commit, ...paths.map(path => "crates/" + path)],
    {cwd: root, env: {...process.env, GIT_NO_LAZY_FETCH:"1"}, stderr:"inherit"})
if (!pack.success || !Bun.spawnSync(["tar", "-x", "-C", dir], {stdin:pack.stdout, stderr:"inherit"}).success)
    throw Error("Cannot stage " + commit)

const mounts: Record<string,string> = {
    text: resolve(rattle, "antt/lib/native-text"), RattleGenerated: logic + "/generated", RattleSep: logic + "/sep",
}
for (const [name, path] of Object.entries<string>(JSON.parse(read(logic + "/generated/antt-project.json")).mounts))
    mounts[name] = resolve(logic, "generated", path)
function project(folder: string, name: string) {
    put(folder + "/antt-project.json", JSON.stringify({name, mounts, "native-extensions":["nat","char","string"]}) + "\n")
}
project(dir + "/Rattle", "Rattle")
mounts.Rattle = dir + "/Rattle"
project(dir, "own")
index(src + "Lib", ["core", "std", ...paths.map(path => path.split("/")[1]!)])
for (const [name, children] of Object.entries({core:["Numbers","Lemmas","Sequences","Unsafe"], std:["System"]})) {
    index(src + name, ["specs"])
    index(src + name + "/specs", children)
    for (const child of children) for (const suffix of [".antt", ""]) {
        const path = name + "/specs/" + child + suffix
        const from = resolve(rattle, "rattle/library", path)
        if (existsSync(from)) cpSync(from, src + path, {recursive:true})
    }
}
const needed: typeof types = {
    ...types, semantics: {lib:"Limits"}, normalize: {tables:"*"},
    bigint: {lib:"Division"}, bigfloat: {lib:"Mode Class"}, numtext: {lib:"ParseError"},
    types: {...types.types, build_ids:"MODULE_BASE MODULE_CORE MODULE_MAIN",
        genv:"Opened", gspecific:"Side PSide PList Shape TupView", gstore:"GArg GNode Check Rewrite",
        templates:"Instance", structs:"Var", gsets:"Put Verdict", gunion:"Up Key", gsettle:"Settle"},
    syntax: {...types.syntax, stream:types.syntax!.stream + " Ctx Dotted", parser:"OpTest After CallState BracketsState StrState"},
    eval: {...types.eval, base_names:"*"}, cli: {session:"Effect"},
}

// The declaration reader lacks vectors of pairs and model type parameters.
// Check the two declarations it cannot read against this snapshot.
function extra(name: string, base: string) {
    function check(file: string, kind: string, expected: string) {
        const text = read(base + "/src/" + file + ".rt").replace(/\/\/[^\n]*/g, "")
        const body = text.split("pub " + kind + " {")[1]?.split("}")[0]
        if (body?.replace(/\s/g,"") !== expected) throw Error("Check " + kind)
    }
    if (name === "types") {
        check("structs", "struct TypeName", "pubname:Vec<u8>,pubvars:Vec<Vec<u8>>,pubbounds:Vec<(u32,u32)>,pubsup:u32,pubmutable:bool,pubfields:Vec<Vec<u8>>,pubftypes:Vec<u32>,")
        return `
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
    if (name === "syntax") {
        check("literal", "enum Value", "None,Int(bool,IntLiteral),Float(bool,bool,Scaled),")
        return `
pub data literal-Value (A B : Type 0) : Type 0 where
  None : literal-Value A B
  Int : Bool → A → literal-Value A B
  Float : Bool → Bool → B → literal-Value A B
`
    }
    return ""
}
for (const path of paths) {
    const name = path.split("/")[1]!, base = dir + "/crates/" + path, items = needed[name]
    index(src + name, items ? ["types", "specs"] : ["specs"])
    if (items) put(src + name + "/types.antt", declarations(name, base, items) + extra(name, base))
    cpSync(base + "/specs", src + name + "/specs", {recursive:true})
    if (existsSync(base + "/lemmas")) cpSync(base + "/lemmas", src + name + "/specs/Lemmas", {recursive:true})
}
index(dir + "/src/Lib", ["Open", "Target"])
cpSync(root + "/docs/frontier/rfc02/from-text/src/Open.antt", dir + "/src/Open.antt")
cpSync(import.meta.dir + "/Target.antt", dir + "/src/Target.antt")

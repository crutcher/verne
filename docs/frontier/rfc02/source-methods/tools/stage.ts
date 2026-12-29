// Adapted from melt-main/stage.ts. Read the archived crates in scratch.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { declarations, types } from "./types"

const project = process.env.EVAL_WORK!
export const read = (path: string) => readFileSync(path, "utf8")
export function write(path: string, content: string) {
    mkdirSync(dirname(path), {recursive: true})
    writeFileSync(path, content)
}
function copyModule(from: string, to: string) {
    mkdirSync(dirname(to), {recursive: true})
    cpSync(from, to, {recursive:true})
}
function mods(path: string, names: string[]) {
    write(path + ".antt", names.map(x => "pub mod " + x + "\n").join(""))
}

// The table reader in fast-paths does not cover a vector of pairs.
// Read this one record with its own small field dictionary.
function typeName(base: string) {
    const fields = read(base + "/src/structs.rt").match(/pub struct TypeName \{([^}]+)\}/)![1]
    const dict: Record<string,string> = {
        "Vec<u8>": "List ℕ", "Vec<Vec<u8>>": "List (List ℕ)", "Vec<(u32, u32)>": "List (ℕ × ℕ)",
        "u32": "ℕ", "bool": "Bool", "Vec<u32>": "List ℕ",
    }
    return "pub record structs-TypeName : Type 0 where\n" + fields.trim().split("\n").map(s => {
        const [, field, ty] = /^pub (\w+): (.+),$/.exec(s.trim())!
        if (!dict[ty]) throw Error("Unknown type " + ty)
        return "  pub " + field + " : " + dict[ty] + "\n"
    }).join("")
}

export function stage() {
    if (!process.env.RATTLE || !process.env.EVAL_WORK) throw Error("Set RATTLE and EVAL_WORK")
    const dir = mkdtempSync(resolve(process.env.EVAL_WORK, "proof-"))
    const lib = resolve(process.env.RATTLE, "antt/lib")
    const rattle = resolve(process.env.RATTLE, "rattle")
    const logic = rattle + "/logic"
    const generated = logic + "/generated"
    const mounts: Record<string,string> = {
        std: lib, native: lib + "/native", text: lib + "/native-text",
        RattleGenerated: generated, RattleSep: logic + "/sep",
    }
    for (const [name,path] of Object.entries<string>(JSON.parse(read(generated + "/antt-project.json")).mounts)) {
        mounts[name] = resolve(generated, path)
    }
    function mount(name: string, source?: string) {
        const to = dir + "/" + name
        write(to + "/antt-project.json", JSON.stringify({name, mounts, "native-extensions": ["nat","char","string"]}))
        if (source) cpSync(source, to + "/src", {recursive:true})
        mounts[name] = to
    }
    mount("Rattle")
    const src = mounts.Rattle + "/src/"
    const crates = ["rattle/facts","rattle/show","math/nat","math/bigint","math/bigfloat","util/numtext","util/utf8","util/unicode","util/normalize",
        ...["semantics","base","lexer","syntax","ast","types","ir","dispatch","xir","eval","lower","platform","cli"].map(x => "verne/" + x)]
    mods(src + "Lib", ["core","std", ...crates.map(x => x.split("/")[1])])
    for (const [name, children] of [["core",["Numbers","Lemmas","Sequences","Unsafe"]], ["std",["System"]]] as const) {
        mods(src + name, ["specs"])
        mods(src + name + "/specs", [...children])
        for (const child of children) for (const suffix of [".antt",""]) {
            const path = name + "/specs/" + child + suffix
            const full = rattle + "/library/" + path
            if (existsSync(full)) copyModule(full, src + path)
        }
    }
    const wanted: typeof types = {
        ...types, semantics: {lib: "Limits"}, normalize: {tables:"*"},
        dispatch: {lib: "Range Dispatched Hit Cache SLOTS"},
        bigint: {lib:"Division"}, bigfloat: {lib:"Mode Class"}, numtext: {lib:"ParseError IntError FloatError WriteError"},
        types: {...types.types, build_ids: "*", gsearch: "Trial",
            genv: "Opened", gspecific: "Side PSide PList Shape TupView", named: "Named",
            gstore: "GArg GNode Check Rewrite", templates: "Instance", structs: "Var", gsets: "Put Verdict", gunion: "Up Key", gsettle: "Settle"},
        cli: {prelude_pins:"*", session:"Effect"},
        lower: {prelude_text:"*"}, eval: {...types.eval, sys_names:"*", prelude_methods:"*", base_names: "*"},
    }
    for (const path of crates) {
        const name = path.split("/")[1], base = project + "/crates/" + path, items = wanted[name]
        mods(src + name, items ? ["types","specs"] : ["specs"])
        if (items) {
            const baseTypes = declarations(name, base, items)
            write(src + name + "/types.antt", supplement(name, base, baseTypes))
        }
        const dest = src + name + "/specs/"
        for (const f of readdirSync(base + "/specs")) copyModule(base + "/specs/" + f, dest + f)
        if (existsSync(base + "/lemmas")) copyModule(base + "/lemmas", dest + "Lemmas")
    }
    write(dir + "/antt-project.json", JSON.stringify({name:"sample", mounts, "native-extensions":["nat","char","string"]}))
    return dir
}

// syntax/src/literal.rt:214–220. The two model types become parameters.
const literal = `
pub data literal-Value (A B : Type 0) : Type 0 where
  None : literal-Value A B
  Int : Bool → A → literal-Value A B
  Float : Bool → Bool → B → literal-Value A B
`


// Supply the four declarations outside the table reader's grammar.
function supplement(name: string, base: string, text: string) {
    if (name === "types") return text + typeName(base)
    if (name === "syntax") return text + literal
    if (name === "numtext") {
        const limit = read(base+"/src/lib.rt").match(/pub const PAD_LIMIT: u64 = (\d+);/)![1]
        return text + "\nabbrev pub PAD_LIMIT : ℕ\nPAD_LIMIT = " + limit + "\n"
    }
    if (name === "dispatch") {
        const fields = read(base+"/src/lib.rt").match(/pub struct Entry \{([^}]+)\}/)![1]
        if (fields.replace(/\s+/g,"") !== "pubsig:TyRef,pubmethod:u32,publive:Range,")
            throw Error("Unexpected dispatch entry")
        return "from Rattle.base.specs use TyRef\n" + text + entry
    }
    return text
}
const entry = `
pub record Entry : Type 0 where
  pub sig : TyRef
  pub method : ℕ
  pub live : Range
`
console.log(stage())

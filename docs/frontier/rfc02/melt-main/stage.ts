// Assemble a scratch AnTT project. All the specification bodies are the
// checkout's own files. Like fast-paths, we supply the generated namespace.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { declarations, types } from "../fast-paths/types"

const here = import.meta.dir
const project = process.env.SOURCE ?? process.env.EVAL_WORK + "/main"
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
    const dir = mkdtempSync(resolve(process.env.EVAL_WORK, "moves-"))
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
    mount("ops", resolve(here, "../one-evaluator/arithmetic/laws/src"))
    mount("machine", resolve(here, "../one-evaluator/machine/src"))
    mount("terms", resolve(here, "../one-evaluator/terms/src"))
    mount("melted", resolve(here, "../melt-proof/src"))
    const src = mounts.Rattle + "/src/"
    const crates = ["rattle/facts","rattle/show","math/nat","math/bigint","math/bigfloat","util/numtext","util/utf8","util/unicode","util/normalize",
        ...["semantics","base","lexer","syntax","ast","types","ir","dispatch","xir","eval"].map(x => "verne/" + x)]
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
        dispatch: {lib: "Dispatched Hit Cache SLOTS"},
        bigint: {lib:"Division"}, bigfloat: {lib:"Mode Class"}, numtext: {lib:"ParseError IntError FloatError WriteError"},
        types: {...types.types, build_ids: "MODULE_BASE MODULE_CORE MODULE_MAIN",
            genv: "Opened", gspecific: "Side PSide PList Shape TupView", named: "Named",
            gstore: "GArg GNode Check Rewrite", templates: "Instance", structs: "Var", gsets: "Put Verdict", gunion: "Up Key", gsettle: "Settle"},
        eval: {...types.eval, base_names: "*"},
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
        if (name === "eval") {
            const head = dest + "Lemmas/Machine.antt"
            write(head, "pub mod Budget\npub mod BudgetProof\n" + read(head))
        }
    }
    write(dir + "/antt-project.json", JSON.stringify({name:"sample", mounts, "native-extensions":["nat","char","string"]}))
    return dir
}

export function antt(dir: string, command: string, ...args: string[]) {
    const exe = process.env.ANTT ?? "antt"
    const start = performance.now()
    const run = Bun.spawnSync(["timeout","595",exe,command,"-j","1","--process-memory","12GiB",...args],
        {cwd:dir, maxBuffer: 32 * 1024 * 1024})
    const log = run.stderr.toString(), out = run.stdout.toString()
    console.log(command, args.join(" "), ((performance.now()-start)/1000).toFixed(3)+" s")
    write(dir + "/" + command + ".log", log)
    if (!run.success) {
        write(dir + "/" + command + ".out", out)
        throw Error("antt " + command + " failed in " + dir + "\n" + (log + out).slice(-2600))
    }
    return out.trim()
}

// syntax/src/literal.rt:214–220. The two model types become parameters.
const literal = `
pub data literal-Value (A B : Type 0) : Type 0 where
  None : literal-Value A B
  Int : Bool → A → literal-Value A B
  Float : Bool → Bool → B → literal-Value A B
`

export function index(dir: string) {
    const files = readdirSync(dir+"/src").filter(f => f !== "Lib.antt" && f.endsWith(".antt"))
    mods(dir+"/src/Lib",files.map(f => f.slice(0,-5)))
}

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
        if (fields.replace(/\s+/g,"") !== "pubsig:TyRef,pubmethod:u32,pubmin:u64,pubmax:Option<u64>,")
            throw Error("Unexpected dispatch entry")
        return "from Rattle.base.specs use TyRef\n" + text + entry
    }
    return text
}
const entry = `
pub record Entry : Type 0 where
  pub sig : TyRef
  pub method : ℕ
  pub min : ℕ
  pub max : Option ℕ
`

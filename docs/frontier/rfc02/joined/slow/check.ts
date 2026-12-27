// From the repository root, run all-by-script/gen/print.ts first. Pass the directory
// printed by one-evaluator/generate.ts to "bun docs/frontier/rfc02/joined/slow/check.ts".
// This checks the slow move against codec.Tree in a new project beside that directory.
import {copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from "node:fs"
import {dirname, join, resolve} from "node:path"
import {type T, bool, family, list, nat, option, show, tail} from "../../same-state/gen/core"
import {cases, enc as tree, foreign, groups, ref, stem} from "../gen/schema"

if (process.argv.length !== 3) throw Error("usage: bun check.ts GENERATED")
const own = resolve(process.argv[2]!)
const work = mkdtempSync(join(dirname(own), "link-"))
const cfg = JSON.parse(readFileSync(join(own, "antt-project.json"), "utf8"))
function project(name: string, extra: Record<string, string>) {
    const dir = join(work, name)
    mkdirSync(join(dir, "src"), {recursive: true})
    const mounts = {...cfg.mounts, ...extra}
    writeFileSync(join(dir, "antt-project.json"), JSON.stringify({...cfg, name, mounts}))
    return dir
}
const codec = project("codec", {})
cpSync(join(import.meta.dir, "../codec/src"), join(codec, "src"), {recursive: true})
const root = project("linking", {codec, own})
for (const file of ["Spines.antt", "Step.antt", "Fuel.antt"]) {
    copyFileSync(join(import.meta.dir, file), join(root, "src", file))
}
writeFileSync(join(root, "src/Lib.antt"), "pub mod Spines\npub mod Agree\npub mod Step\npub mod Fuel\n")

const name = (d: string) => (d.startsWith('"julia.Names.') ? "N." : "J.") + tail(d)
function pattern(ctor: string, xs: string[]) {
    return "(" + [name('"' + ctor + '"'), ...xs].join(" ") + ")"
}
const enc = (t: T) => tree(t).replaceAll(/\benc/g, "W.enc")
const lines = [`-- Generated from the types reached by the two arguments of move.
from std.Path use ◌≡◌, ◌∙◌, refl
from linking.Spines use Exact, join, fixed, both, exactNat, exactBool, exactState_Ref, exactList, exactOption, exactBoth, sameText, sameRef
use codec.Tree as W
use julia.State as J
use julia.Names as N
use terms.Table as T
use terms.Small as Small
use terms.Term as Term
use own.Data as D
`]

// The five recursive sorts already have a single canonical tree in the slow
// engine. Compare that encoder directly to the corresponding Tree encoder.
function leaf(t: T, x: string) {
    if (t === nat) return "refl"
    if (t === ref) return "(sameRef " + x + ")"
    if (Array.isArray(t) && t[0] === list && t[1] === nat) return "(sameText " + x + ")"
    if (typeof t === "string" && (t === foreign || family.includes(t))) return "(same" + tail(t) + " " + x + ")"
    throw Error("unknown family field " + show(t))
}
for (const d of [foreign, ...family]) {
    if (d === family[0]) lines.push("mutual")
    const pad = d === foreign ? "" : "  "
    const fn = "same" + tail(d)
    const slow = d === foreign ? "T.foreign" : "T.enc" + tail(d)
    lines.push(`${pad}${fn} : (x : ${name(d)}) → ${slow} x ≡ ${enc(d)} x`)
    for (const {ctor, fields} of cases(d)) {
        const xs = fields.map((_, i) => "p" + i)
        const ps = fields.map((t, i) => leaf(t, xs[i]!))
        const body = d === foreign ? ps[0] : ps.reduceRight((b, p) => "(join " + p + " " + b + ")", "refl")
        lines.push(pad + fn + " " + pattern(ctor, xs) + " = " + (ps.length ? "join refl " + body : "refl"))
    }
}
for (const d of [foreign, ...family]) {
    const k = stem(d)
    lines.push("", `exact${k} : Exact T.t${k} ${enc(d)}`, `exact${k} x v p = p ∙ same${tail(d)} x`)
}

// Every other type is a product or a tagged product. Each field has a
// type code in the slow engine and a proof that its tree is unique.
function describe(t: T): [string, string] {
    if (t === nat) return ["Term.natT", "exactNat"]
    if (t === bool) return ["Small.boolT", "exactBool"]
    if (typeof t === "string") {
        const code = t === ref ? "Small.refT" : (family.includes(t) || t === foreign ? "T.t" : "D.t") + stem(t)
        return [code, "exact" + stem(t)]
    }
    const [d, ...args] = t
    const kind = d === list ? "List" : d === option ? "Option" : d === "×" && args.length === 2 ? "Both" : ""
    if (!kind) throw Error("unknown type " + show(t))
    const code = d === "×" ? "Term.prod" : d === list ? "Small.listT" : "Small.optionT"
    const fs = args.map(describe)
    const codes = fs.map(f => f[0]).join(" ")
    return [`(${code} ${codes})`, `(exact${kind} ${codes} ${args.map(enc).join(" ")} ${fs.map(f => f[1]).join(" ")})`]
}
for (const d of groups.flat()) {
    if (d === ref || d === foreign || family.includes(d)) continue
    const fn = "exact" + stem(d)
    lines.push("", `pub ${fn} : Exact D.t${stem(d)} ${enc(d)}`)
    for (const {ctor, fields, keys} of cases(d)) {
        const xs = fields.map((_, i) => keys ? "x." + keys[i] : "p" + i)
        const body = fields.map((t, i) => "(" + describe(t)[1] + " " + xs[i] + ")")
            .reduceRight((b, p) => "(both " + p + " " + b + ")", "fixed")
        lines.push(fn + " " + (keys ? "x = " : pattern(ctor, xs) + " = both fixed ") + body)
    }
}

writeFileSync(join(root, "src/Agree.antt"), lines.join("\n") + "\n")
console.log(root)
const result = Bun.spawnSync([process.env.ANTT ?? "antt", "check", "-j", "1", "--process-memory", "4GiB", "src"],
    {cwd: root, stdout: "inherit", stderr: "inherit"})
if (!result.success) process.exit(result.exitCode || 1)

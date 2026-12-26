// Normalize the starting state of a sample, or run the definition with
// quiet inputs until the bound, the first request or the end.
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from "node:fs"
import {resolve} from "node:path"
import {parseArgs} from "node:util"
import {wanted} from "../evaluator/answer"

const {positionals, values} = parseArgs({
  allowPositionals: true,
  options: {
    project: {type: "string"},
    images: {type: "string", default: process.env.IMAGES},
    plain: {type: "boolean"},
    quiet: {type: "string"},
  },
})
const [id] = positionals
if (positionals.length !== 1 || !/^[A-Z][A-Za-z0-9_]*$/.test(id)
    || [values.project, values.plain, values.quiet].filter(Boolean).length !== 1) {
  throw Error("Use image.ts ID [--images DIR] (--project OWN | --plain | --quiet MOVES)")
}
if (values.quiet && !/^(0|[1-9][0-9]*)$/.test(values.quiet)) throw Error("Expected a natural move bound")
if (!process.env.EVAL_WORK) throw Error("Set EVAL_WORK to a scratch directory")

if (!values.images) throw Error("Supply --images DIR or set IMAGES")
const image = resolve(values.images, id + "Image.antt")
const run = readFileSync(resolve(values.images, "Run" + id + ".antt"), "utf8")
const match = run.match(/^answer = report \w+ \(nth (calls|throws|leavers) (\d+)\)$/m)
if (!match) throw Error("Expected a single-program runner")
const [, table, row] = match
const reference = wanted(run, readFileSync(image, "utf8"), "answer")

const project = values.project ? resolve(values.project) : resolve(import.meta.dir, "../definition")
const cfg = JSON.parse(readFileSync(resolve(project, "antt-project.json"), "utf8"))
if (cfg.name !== (values.project ? "own" : "julia")) throw Error("Unexpected project name")
const mounts: Record<string, string> = {[cfg.name]: project}
for (const [name, path] of Object.entries(cfg.mounts)) mounts[name] = resolve(project, path as string)
const dir = mkdtempSync(resolve(process.env.EVAL_WORK, "image-" + id + "-"))
console.error(dir + "  " + table + " " + row + "  rc1 stdout " + JSON.stringify(reference.out.toString("hex"))
              + "  stderr " + JSON.stringify(reference.err.toString("hex")))
writeFileSync(resolve(dir, "antt-project.json"), JSON.stringify({
  name: "sample", mounts, "native-extensions": cfg["native-extensions"],
}))
mkdirSync(resolve(dir, "src"))
copyFileSync(image, resolve(dir, "src", id + "Image.antt"))
writeFileSync(resolve(dir, "src/Lib.antt"), "pub mod " + id + "Image\npub mod Start\n")

const extra = values.project ? `from machine.Core use V
from own.Encode use encodeState` : values.quiet ? `from julia.State use quiet
from julia.Step use move
from julia.Meaning use Sight, view
from julia.Driven use asked
from julia.Choice use ours` : ""
const body = values.project ? `abbrev pub encoded : V
encoded = encodeState initial` : values.quiet ? `abbrev scan : ℕ → ℕ → State → ℕ × Sight
scan zero n s = (n, view s)
scan (suc k) n s = elim s.over [
    some _ ↦ (n, view s)
  | none ↦ elim (asked (view s)) [
      some _ ↦ (n, view s)
    | none ↦ scan k (suc n) (move ours 0 quiet s)
    ]
  ]

abbrev pub result : ℕ × Sight
result = scan ${values.quiet} 0 initial` : ""
writeFileSync(resolve(dir, "src/Start.antt"), `from Prim.Native.Nat use ℕ${values.quiet ? ", zero, suc" : ""}
from std.List use List, []
from std.Option use Option, some, none
from julia.State use State, Val
from julia.Run use booted
from julia.Lists use nth
from sample.${id}Image use image, ${table}
${extra}

-- A missing entry would require a proof of the empty type.
abbrev Present : {A : Type 0} → Option A → Type 0
Present none = ⊥
Present (some _) = Unit {0}

abbrev select : {A : Type 0} (x : Option (Val × A × List ℕ × List ℕ)) → Present x → Val
select none p = absurd p
select (some (f, _, _, _)) _ = f

abbrev pub initial : State
initial = booted image (select (nth ${table} ${row}) tt) []

${body}
`)

const checker = process.env.ANTT ?? "antt"
const command = [checker, "nf", "-j", "1", "--process-memory", "2500MiB", "--whole"]
if (values.project) command.push("--shared")
command.push("src/Start.antt", values.project ? "encoded" : values.quiet ? "result" : "initial")
const r = Bun.spawnSync(command, {cwd: dir, stdout: "inherit", stderr: "inherit"})
if (!r.success) process.exit(r.exitCode || 1)

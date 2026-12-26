// Call Julia's exporter and evaluator separately. Restrict the samples to quiet runs with exact answers.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { parse, type Value } from "../../evaluator/answer"
import { print, type Program, rootOf } from "../../evaluator/core"
import { evaluate } from "../../evaluator/evaluate"
import * as find from "../../evaluator/find"
import { pack } from "../../evaluator/pack"

const here = import.meta.dir, rfc = resolve(here, "../.."), definition = rfc + "/definition"
if (!process.env.EVAL_WORK) throw Error("Set EVAL_WORK to a writable scratch directory")
const work = resolve(process.env.EVAL_WORK, "programs"), src = work + "/src"
const antt = find.antt(), bin = find.evaluator()
const read = (f: string) => readFileSync(f, "utf8")
mkdirSync(src, {recursive: true})
writeFileSync(work + "/antt-project.json", find.project("many", {julia: definition}))

function julia(...args: string[]) {
  const r = Bun.spawnSync([find.julia(), "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64", ...args],
    {cwd: work, env: {...process.env, TMPDIR: work, OPENBLAS_NUM_THREADS: "1"}, timeout: 180_000})
  if (!r.success) throw Error(r.stderr.toString().slice(-1200))
  return r.stdout.toString()
}

// For Direct each wrapper returns (f, args, result). Start at f, with args, and compare to result.
// All other programs start at their own zero-argument method.
function compile(image: string, file: string) {
  console.log(julia(definition + "/tools/export.jl", "--batch", file, src).trim())
  const text = read(src + "/" + image + "Image.antt")
  const programs: Program[] = []
  const decls = [`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Option use Option, none, some
from julia.State use Image, State, Ending, Val, returned, uncaught, struct, more, empty
from julia.Choice use ours
from julia.Run use booted, quietly, lasts
from julia.Lists use nth
from julia.Types use given
from many.${image}Image use image, calls, throws

abbrev pub Sample : Type 0
Sample = ℕ × Option State × Option Ending × Option Ending × List ℕ × List ℕ × Option State

abbrev sample : State → Ending → List ℕ → List ℕ → Sample
sample s e a b =
  let n = lasts ours 2000 s in
  (n, some s, some e, (quietly ours n s).over, a, b, ${image === "First" ? "some (quietly ours 1 s)" : "none"})

abbrev try_one : Image → (Val → Ending) → Option (Val × Val × List ℕ × List ℕ) → Sample
${image === "Direct"
 ? "try_one im finish (some (_, struct t (more f (more (struct u vs) (more x empty))), a, b)) = sample (booted im f (given vs)) (finish x) a b"
 : "try_one im finish (some (f, x, a, b)) = sample (booted im f []) (finish x) a b"}
try_one im finish _ = (0, none, none, none, [], [], none)
`]
  // Solo asks the same call with only its own method in the event list.
  // The whole exported heap and type declarations stay in the input.
  if (image === "Solo") decls.push(`abbrev solo : ℕ → Image
solo k = record image { defs = record image.defs { events =
  elim (nth image.defs.events k) [ some e ↦ [ e ] | none ↦ [] ]
} }\n`)
  for (const part of ["calls", "throws"]) {
    const rows = text.split("\n" + part + " = ")[1]!.split("\n\n")[0]!
    for (const row of rows.split("\n").filter(s => s.startsWith("  ("))) {
      const m = row.match(/  -- (\d+) (?:function )?(t\d+)\(\)/)
      if (!m) throw Error("Unrecognized program in " + image)
      const term = part + "_" + m[1], id = image + "." + m[2]
      let im = "image"
      if (image === "Solo") {
        const entry = text.split("\n").filter(s => s.startsWith("  adds " + m[2] + "‹"))
        const index = entry[0]?.match(/  -- (\d+)$/)?.[1]
        if (!index || entry.length !== 1) throw Error("No unique method for " + id)
        im = "(solo " + index + ")"
      }
      programs.push({image, term, id})
      decls.push(`abbrev pub ${term} : Sample
${term} = try_one ${im} ${part === "calls" ? "returned" : "uncaught"} (nth ${part} ${m[1]})\n`)
    }
  }
  if (!programs.length) throw Error("No program in " + image)
  writeFileSync(src + "/Lib.antt", `pub mod ${image}Image\npub mod Run${image}\npub mod Batch\n`)
  writeFileSync(src + "/Run" + image + ".antt", decls.join("\n"))
  print(antt, work, work, programs)
  return programs
}

function args(x: Value, expected: string) {
  if (typeof x === "string" || x.ctor !== expected) throw Error("Expected " + expected)
  return x.args
}
function save(id: string, moves: number, state: Value, expected: Value) {
  writeFileSync(work + "/" + id + ".json", JSON.stringify({id, moves, state, expected})+"\n")
}
function run(p: Program) {
  const file = work + "/candidate.pack"
  pack(work + "/" + p.image + ".core", rootOf(p), file, work + "/shared.core")
  const {wire} = evaluate(bin, [file], 30)
  const result = parse(wire, JSON.parse(read(file + ".json")).ctors)
  const [n, opt, expected, actual, out, err, after] = args(result, "#record:0,1,2,3,4,5,6")
  const state = args(opt!, "std.Option.some")[0]!, moves = Number(n)
  const right = JSON.stringify(actual) === JSON.stringify(expected) &&
    !/"julia\.State\.(ref|item|ptr|gap)"/.test(JSON.stringify(expected))
  if (right && [out,err].every(x => typeof x === "object" && x.ctor === "std.List.Defs.[]")) {
    save(p.id, moves, state, expected!)
    if (p.image === "First" && moves > 1) save(p.id+".after1", moves-1, args(after!, "std.Option.some")[0]!, expected!)
    return [p.id, moves, "right"].join("\t")
  } else {
    return [p.id, moves, "skipped"].join("\t")
  }
}

// These samples cover the dispatch path and the first terms of the definition's comparison suite.
// Each chosen test is a single line. Leave the helper declarations in their original places.
const groups: Record<string, [string, number[]?]> = {
  First: [here + "/First.jl"], Direct: [here + "/Direct.jl"],
  Flow: [here + "/Flow.jl"], Solo: [here + "/Flow.jl"],
  Depth: [rfc + "/stackless/depth.jl"],
  Words: [rfc + "/base-compiled/tools/words.jl"],
  Methods: [rfc + "/fast-paths/methods.jl"],
  Programs: [rfc + "/unknown-inputs/programs.jl"],
  Extras: [rfc + "/unknown-inputs/extras.jl"],
  Gcd: [rfc + "/unknown-inputs/base/gcd.jl"],
  Push: [rfc + "/unknown-inputs/base/push.jl"],
  Reverse: [rfc + "/unknown-inputs/base/reverse.jl"],
  Control: [definition + "/tools/programs/many_control.jl", [2, 4, 5, 8, 17, 18, 20, 26, 27, 28, 30, 42, 51, 57, 58, 65, 66, 67, 68, 69, 70, 74, 76, 85, 86, 87]],
  Values: [definition + "/tools/programs/many_values.jl", [2, 3, 4, 5, 7, 8, 9, 10, 54, 55, 56, 57, 58, 70, 71, 72, 74, 77, 78, 79, 80, 81, 83, 84, 86, 88, 91, 92]],
}

const names = process.argv.slice(2)
for (const name of names.length ? names : ["First"]) {
  if (!Object.hasOwn(groups,name)) throw Error("Choose from " + Object.keys(groups).join(" "))
  const [from, ids] = groups[name]!
  const file = work + "/" + name + ".jl"
  const selected = new Set(ids)
  const source = read(from).split("\n").map(line => {
    const t = /^(?:function )?t(\d+)\(\)/.exec(line)
    if (!t || !ids) return line
    if (!line.includes(" = ") && !line.endsWith("end")) throw Error("Expected a one-line function")
    return selected.delete(Number(t[1])) ? line : ""
  })
  if (selected.size) throw Error("Missing function in " + from)
  writeFileSync(file, source.join("\n"))
  const results = compile(name, file).map(p => {
    const row = run(p)
    console.log(row)
    return row
  })
  writeFileSync(work + "/" + name + ".tsv", results.join("\n") + "\n")
}

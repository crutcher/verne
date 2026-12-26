// Quiet failures from the script yardstick. From all-by-script run
//   nice -n 19 bun examples/yardstick.ts C048 C007 C171
//   nice -n 19 bun driver/check.ts "$EVAL_WORK"/yard/programs/C*.t001.json
// This uses the unmodified yardstick lowerer, wrapper and single-call exporter.
// The checks on rc1, translation and evaluator are outside the Rattle theorem.
// Each TypeError carries a string reference. To check its contents too, run driver/check.ts
// with --dump FILE on that case alone, then nice -n 19 bun examples/yardstick.ts --verify FILE.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { parse, type Value } from "../../evaluator/answer"
import { print, type Program, rootOf } from "../../evaluator/core"
import { evaluate } from "../../evaluator/evaluate"
import * as find from "../../evaluator/find"
import { pack } from "../../evaluator/pack"

if (!process.env.EVAL_WORK) throw Error("Set EVAL_WORK to a writable scratch directory")
const rfc = resolve(import.meta.dir, "../.."), yard = rfc + "/yardstick"
const work = resolve(process.env.EVAL_WORK, "yard/programs"), src = work + "/src"
const definition = rfc + "/definition", exporter = definition + "/tools/export.jl"
const read = (f: string) => readFileSync(f, "utf8")
const key = (id: string) => id + ".t001"
const tuple = "typ (named K.Tuple′ (pack [ typ K.Int64, typ K.Bool ]))"
// These type errors all hold an empty context string made by the program.
function typeError(func: string, expected: string, got: string) {
  return `struct K.TypeError (pack [ sym (bytes "${func}"), ref K.String (made (start 0) 0), typ ${expected}, ${got} ])`
}
const cases = new Map<string, [string, string, string]>([
  // Each row names the source and the expected exception in Julia and in the definition.
  ["C048", ["fieldtype_bounds_none", "BoundsError(Int64, 1)",
    "struct K.BoundsError (pack [ typ K.Int64, bits K.Int64 1 ])"]],
  ["C007", ["bool_divide", "DivideError()", "struct K.DivideError empty"]],
  ["C171", ["subtype_not_type_left", 'TypeError(:<:, "", Type, 1)',
    typeError("<:", "TYPE", "bits K.Int64 1")]],
  ["C055", ["fieldtype_not_type", 'TypeError(:fieldtype, "", DataType, (1, 2.0))',
    typeError("fieldtype", "K.DataType", "tuple_of [ K.Int64, K.Float64 ] [ bits K.Int64 1, bits K.Float64 4611686018427387904 ]")]],
  ["C053", ["fieldtype_not_datatype", 'TypeError(:fieldtype, "", DataType, Type{Int64})',
    typeError("fieldtype", "K.DataType", "typ (type (typ K.Int64))")]],
  ["C044", ["fieldtype_bad_index", 'TypeError(:fieldtype, "", Symbol, 1.0)',
    typeError("fieldtype", "K.Symbol", "bits K.Float64 4607182418800017408")]],
  ["C049", ["fieldtype_bounds_tuple", "BoundsError(Tuple{Int64, Bool}, 3)",
    `struct K.BoundsError (pack [ ${tuple}, bits K.Int64 3 ])`]],
  ["C051", ["fieldtype_missing_tuple", "FieldError(Tuple{Int64, Bool}, :x)",
    `struct K.FieldError (pack [ ${tuple}, sym (bytes "x") ])`]],
  ["C045", ["fieldtype_bad_index_type", 'TypeError(:fieldtype, "", Symbol, Int64)',
    typeError("fieldtype", "K.Symbol", "typ K.Int64")]],
])
const ids = process.argv.slice(2)
if (ids[0] === "--verify") {
  const dump = JSON.parse(read(ids[1]!))
  const id = [...cases.keys()].find(i => dump.id === key(i) + ".resume")
  if (!id || dump.moves !== 0 || JSON.stringify(dump.state) !== read(work + "/" + key(id) + ".end"))
    throw Error("Expected the whole final state of a completed yardstick case")
  console.log(id, "whole final state agrees")
  process.exit(0)
}
if (!ids.length) ids.push(...cases.keys())
if (new Set(ids).size !== ids.length || ids.some(id => !cases.has(id))) throw Error("Choose from " + [...cases.keys()].join(" "))

const bin = find.evaluator(), antt = find.antt()
mkdirSync(src, {recursive: true})
writeFileSync(work + "/antt-project.json", find.project("many", {julia: definition}))

function julia(args: string[], status = 0) {
  const p = Bun.spawnSync([find.julia(), "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64", ...args],
    {cwd: work, env: {...process.env, TMPDIR: work, OPENBLAS_NUM_THREADS: "1"}, timeout: 180_000})
  const out = p.stdout.toString(), err = p.stderr.toString()
  if (p.exitCode !== status || (status === 0 && err)) throw Error("Unexpected Julia result " + err.slice(-600))
  return {out, err}
}

function prepare(id: string) {
  const [name, error, model] = cases.get(id)!
  const file = resolve(rfc, "../../../tests/conformance/run/" + name + ".jl")
  const wrapped = work + "/" + id + ".jl", lowered = work + "/" + id + ".jls"
  // As in yardstick.py, diagnostics from uncaught exceptions come after program output.
  const a = julia([file], 1), b = julia([file], 1)
  if (a.out || b.out || a.err !== b.err || !a.err.startsWith("ERROR: LoadError: "))
    throw Error(id + " did not fail quietly twice")
  const check = `try; Base.include(Main, ARGS[1]); catch e
    e isa LoadError && e.error === ${error} || rethrow()
    print("equal")
  end`
  if (julia(["-e", check, file]).out !== "equal") throw Error(id + " failed differently")
  julia([yard + "/lower.jl", file, lowered])
  writeFileSync(wrapped, read(yard + "/wrapped.jl").replace("@DOCS@", "false").replace("@PATH@", JSON.stringify(lowered)))
  if (julia([exporter, "--alone", wrapped]).out !== "t001\tthrows " + error.split("(")[0] + "\n")
    throw Error(id + " failed differently after wrapping")
  // The single-call exporter writes NAME.antt. An absolute NAME keeps it in scratch.
  julia([exporter, wrapped, "t001()", src + "/" + id + "Image"])
  writeFileSync(src + "/Run" + id + ".antt", `from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Option use Option, none, some
from text.TextBytes use bytes
use julia.Known as K
from julia.State use State, Ending, Ty, Cell, bits, empty, made, named, ref, start, struct, sym, typ, type, uncaught
from julia.Rows use tuple_of
from julia.Run use booted, quietly, lasts
from julia.Choice use ours
from julia.Maps use get
from julia.Types use pack
from julia.TypeRows use TYPE
from many.${id}Image use image, callee, arguments

abbrev pub Context : Type 0
Context = Option (Ty × ℕ × List Cell)

abbrev context : State → Context
context t = elim (get (made (start 0) 0) t.heap) [
    some o ↦ some (o.type, o.bytes, o.cells)
  | none ↦ none
  ]

abbrev pub answer : ℕ × State × State × Option Ending × Option Ending × Context × Context
answer =
  let s = booted image callee arguments in
  let n = lasts ours 100 s in
  let t = quietly ours n s in
  (n, s, t, t.over, some (uncaught (${model})), ${error.startsWith("TypeError(")
    ? "context t, some (K.String, 9, [ some (bits K.UInt8 0) ])" : "none, none"})
`)
  return {image: id, id: key(id), term: "answer"}
}

const table = read(yard + "/table-repaired.tsv").split("\n").map(row => row.split("\t"))
const programs: Program[] = ids.map(prepare)
writeFileSync(src + "/Lib.antt", ids.map(x => "pub mod " + x + "Image\npub mod Run" + x + "\n").join("") + "pub mod Batch\n")
print(antt, work, work, programs)
for (const p of programs) {
  const file = work + "/" + p.image + ".pack"
  pack(work + "/" + p.image + ".core", rootOf(p), file, work + "/shared.core")
  const {wire} = evaluate(bin, [file], 40)
  const sample: Value = parse(wire, JSON.parse(read(file + ".json")).ctors)
  if (typeof sample === "string" || sample.ctor !== "#record:0,1,2,3,4,5,6") throw Error("Malformed sample")
  const [n, state, end, actual, expected, got, want] = sample.args
  const row = table.find(t => t[0] === p.image)
  if (row?.[1] !== "run/" + cases.get(p.image)![0] || row[2] !== "right" || row[3] !== n ||
      JSON.stringify(actual) !== JSON.stringify(expected) || JSON.stringify(got) !== JSON.stringify(want))
    throw Error(p.id + " disagrees with the yardstick or rc1")
  writeFileSync(work + "/" + p.id + ".end", JSON.stringify(end))
  writeFileSync(work + "/" + p.id + ".json", JSON.stringify({id: p.id, moves: Number(n), state, expected})+"\n")
  console.log(p.id, n, "quiet moves, evaluator agrees with rc1")
}

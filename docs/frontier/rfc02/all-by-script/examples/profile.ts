// Find functions exercised after decoding, without charging boot to the first move.
// The unproved evaluator can pack a call on a literal state using the already printed definitions.
import { readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { pack } from "../../evaluator/pack"
import { parse, type Value } from "../../evaluator/answer"
import { evaluator } from "../../evaluator/find"

if (!process.env.EVAL_WORK || process.argv.length < 3)
  throw Error("Set EVAL_WORK and provide one or more program ids, e.g. First.t001")
const work = resolve(process.env.EVAL_WORK, "programs")
const read = (f:string) => readFileSync(f, "utf8")
const bin = evaluator()

// Quote only first-order values printed by evaluator/answer. This file is input to pack, not a proof.
function literal(v: Value): string {
  if (typeof v === "string") return "(\\nat " + v + ")"
  if (v.ctor.startsWith("#record:")) {
    const names = v.ctor.slice("#record:".length).split(",")
    return "(record {" + v.args.map((a,i) => names[i] + " = " + literal(a)).join("; ") + "})"
  }
  return "(" + [JSON.stringify(v.ctor), ...v.args.map(literal)].join(" ") + ")"
}

for (const id of process.argv.slice(2)) {
  if (!/^\w+\.t\d+(?:\.after1)?$/.test(id)) throw Error("Expected a program id, got " + id)
  const {state, expected, moves} = JSON.parse(read(work + "/" + id + ".json"))
  const src = work + "/sample.core", file = work + "/profile.pack"
  writeFileSync(src, `"sample" : "std.Option.Option" {0} "julia.State.Ending"
"sample" = ("julia.Run.quietly" "julia.Choice.ours" (\\nat ${moves}) ${literal(state)}).over
`)
  pack(src, "sample", file, work + "/shared.core")
  const out = Bun.spawnSync([bin, file, "--plain", "--profile"], {maxBuffer: 100_000_000, timeout: 120_000})
  if (!out.success) throw Error(out.stderr.toString().slice(-500))
  const {globals, owners, ctors} = JSON.parse(read(file + ".json"))
  const got = parse(out.stdout.toString(), ctors)
  if (JSON.stringify(got) !== JSON.stringify(expected)) throw Error(id + " ended differently in the profile")

  // Charge instruction counts to the definition that owns the code, as in evaluator/profile.ts.
  const rows = new Map<string, number[]>()
  let which = 0
  for (const line of out.stderr.toString().trim().split("\n")) {
    const [tag, a, b, c] = line.split(" ")
    if (tag !== "pc" && tag !== "call") continue
    if (tag === "pc") while (owners[which+1]?.[0] <= Number(a)) which++
    const key = globals[tag === "pc" ? owners[which][1] : Number(a)]
    const item = rows.get(key) ?? [0,0,0]
    if (tag === "pc") item[0] += Number(b)
    else { item[1] += Number(b); item[2] += Number(c) }
    rows.set(key, item)
  }
  const show = [...rows].filter(([k]) => k.startsWith("julia.")).sort(([a],[b]) => a.localeCompare(b))
  console.log(id, moves, "moves,", show.length, "globals")
  writeFileSync(work + "/" + id + ".profile", "function\tself\tcalls\tinclusive\n" +
    show.map(([k,v]) => [k,...v].join("\t") + "\n").join(""))
}

// Direct enumeration on a small tree. This oracle uses neither corners
// nor intersections. Dispatch by checking every ordered pair of hits.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { check, type Decl, type Row, type Sig } from "./upgrade"

const row = (sig: Sig): Row => ({ sig, id: sig.join(",") })
const pairs = (names: string[]) => names.flatMap(x => names.map(y => [x, y]))
const sub = (x: Sig, s: Sig) => s.every((t, i) => t === "Any" || x[i] === t)
function winner(table: Row[], x: Sig) {
  const hits = table.filter(s => sub(x, s.sig))
  return hits.find(s => hits.every(t => sub(s.sig, t.sig)))?.id
}
function subsets(rows: Row[]) {
  const sets: Row[][] = [[]]
  for (const r of rows) sets.push(...sets.map(set => [...set, r]))
  return sets
}
const decls = [{ name: "L", parent: "Any" }]
const patterns = pairs(["Any", "L"])
const tables = subsets(patterns.map(row))
const calls = pairs(["L", "+Any"])
const methods = pairs(["Any", "L", "+Any"]).map(row)
let checks = 0, safe = 0, batches = 0, contexts = 0, cases = 0, successes = 0
let rejected = 0, witnesses = 0, clients = 0, blocked = 0, hidden = 0
for (const a of tables) for (const b of tables) {
  const used = new Set([...a, ...b].map(s => s.id))
  const legal = subsets(methods.filter(s => !used.has(s.id)))
  for (const pattern of patterns) {
    const result = check(decls, a, b, pattern)
    const xs = calls.filter(x => sub(x, pattern))
    let broke = false, isolated = false
    for (const c of legal) {
      ++contexts
      const old = [...a, ...c], next = [...b, ...c]
      for (const x of xs) {
        ++cases
        const was = winner(old, x)
        if (was === undefined) continue
        ++successes
        if (winner(next, x) !== was) {
          broke = true
          if (c.length === 0) isolated = true
        }
      }
    }
    ++checks
    if (!broke) ++safe
    else ++rejected
    if (broke && !isolated) ++hidden
    if (result.corners > 1) ++batches
    blocked += result.blocked
    assert.equal(result.safe, !broke)
    for (const f of result.failures) {
      ++witnesses
      const c = f.client ? [row(f.client)] : []
      if (c.length) ++clients
      assert(c.every(s => !used.has(s.id)))
      assert(xs.some(x => x.join() === f.call.join()))
      assert.equal(winner([...a, ...c], f.call), row(f.winner).id)
      assert.notEqual(winner([...b, ...c], f.call), row(f.winner).id)
    }
  }
}
console.log({ checks, safe, rejected, hidden, batches, blocked, contexts, cases, successes, witnesses, clients })

// Boundary cases with more than two names or changed method identities.
const tree: Decl[] = [
  { name: "Integer", parent: "Any", open: true },
  { name: "Int64", parent: "Integer" },
  { name: "String", parent: "Any" }
]
const cross = [["Integer", "Any"], ["Any", "Integer"]].map(row)
const meet = row(["Integer", "Integer"])
const broad = ["Any", "Any"]
assert(check(tree, cross, [...cross, meet], broad).safe)
const added = row(["Int64", "Any"])
const missed = check(tree, cross, [...cross, added], ["Int64", "Integer"])
assert.deepEqual(missed.failures[0].client, meet.sig)
assert.deepEqual(missed.failures[0].call, ["Int64", "+Integer"])
assert(check(tree, cross, [...cross, added], ["String", "Integer"]).safe)
const replaced = [{ ...meet, id: "replacement" }]
assert(!check(tree, [meet], replaced, broad).safe)
assert(check(tree, [meet], replaced, ["String", "Any"]).safe)
assert(check(tree, [meet], [], broad, ["Integer"]).safe)
assert(!check(tree, [meet], [], broad, ["Int64"]).safe)
assert.throws(() => check(tree, [meet, meet], [], broad))
assert.throws(() => check(tree, [meet], [], ["Unknown", "Any"]))
assert.throws(() => check(tree, [meet], [], ["Integer"]))

// A batch may reserve the only offending signature. With one more open
// position there can still be a fresh client outside the reserved set.
assert(!check(decls, [], [row(["L"])], ["Any"]).safe)
assert.equal(check(decls, [], [row(["L"]), row(["Any"])], ["Any"]).blocked, 1)
const other = check(decls, [], [row(["L", "Any"]), row(broad)], broad)
assert.deepEqual(other.failures[0].client, ["Any", "+Any"])
console.log("Boundary checks passed")

// The nominal projection in showerror.jl includes all public methods of
// this function in the two snapshots. Check each arity independently.
const capture = readFileSync(new URL("./METHODS.tsv", import.meta.url), "utf8")
const records = capture.trimEnd().split("\n").slice(1).map(line => line.split("\t"))
const errorType = "Printf.InvalidFormatStringError"
const parents = new Map<string, string>()
for (const [, , , name, parent] of records) if (name !== "Any") parents.set(name, parent)
const declarations: Decl[] = [
  { name: "IO", parent: "Any", open: true },
  { name: "Exception", parent: "Any", open: true },
  { name: "Core.WrappedException", parent: "Exception", open: true },
  ...Array.from(parents, ([name, parent]) => ({ name, parent }))
]
for (const arity of ["2", "3"]) {
  const methods = records.filter(r => r[2] === arity)
  const rows = methods.map(([id, , , t]) => ({ id, sig: arity === "2" ? ["IO", t] : ["IO", t, "Any"] }))
  const base = rows.filter((_, i) => methods[i][1] === "base")
  const p = arity === "2" ? ["IO", "Exception"] : ["IO", "Exception", "Any"]
  const full = check(declarations, base, rows, p)
  const outside = check(declarations, base, rows, p, [errorType])
  assert(outside.safe)
  assert.equal(full.safe, arity === "3")
  if (!full.safe) {
    assert.deepEqual(full.failures[0].call, ["+IO", errorType])
    assert.deepEqual(full.failures[0].winner, ["IO", "Any"])
  }
  console.log("showerror", arity, base.length, rows.length, "full", full.safe, "outside", outside.safe)
}

// With a new capture from exceptions.jl, take each surveyed row out in
// turn. This is a controlled edit of rc2, not a historical reconstruction.
if (process.argv[2]) {
  const data = readFileSync(process.argv[2], "utf8").trimEnd().split("\n").map(line => line.split("\t"))
  const tree: Decl[] = [
    ...declarations.slice(0, 3),
    { name: "ProbeIO", parent: "IO" },
    ...data.filter(([t]) => t !== "Any").map(([name, parent]) => ({ name, parent }))
  ]
  const full = data.map(([t]) => row(["IO", t]))
  const p = ["IO", "Exception"]
  const client = row(["ProbeIO", "Exception"])
  const targets = data.filter(r => r[2] === "true")
  assert.equal(targets.length, 3)
  for (const [t] of targets) {
    const old = full.filter(r => r.sig[1] !== t)
    const alone = check(tree, old, full, p)
    assert.deepEqual(alone.failures[0].winner, ["IO", "Any"])
    const combined = check(tree, [...old, client], [...full, client], ["ProbeIO", t])
    assert.deepEqual(combined.failures[0].winner, client.sig)
    assert(check(tree, old, full, p, [t]).safe)
    console.log(t, "loses fallback and client, passes outside")
  }
}

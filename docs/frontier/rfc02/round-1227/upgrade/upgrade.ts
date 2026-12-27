// A finite test for all old successful calls under a nominal pattern.
// Names are atoms, including Any. Supply one generic of one fixed arity.
// A row id denotes a method identity. Give a replacement a new id.
export type Sig = readonly string[]
export type Row = { sig: Sig, id: string }
export type Decl = { name: string, parent: string, open?: boolean }
export type Failure = {
  edit: "remove" | "add", row: Row, call: Sig, winner: Sig, client: Sig | null
}

const key = (sig: Sig) => sig.join(",")
const volume = (limit: number[]) => limit.reduce((n, k) => n * (1n + BigInt(k)), 1n)

// Index each coordinate from the call (0) to Any. The first offending
// coordinate partitions the difference of two boxes. Visit at most one
// more tuple than the number of blocked signatures before returning.
function* outside(m: number[], r: number[]): Generator<number[]> {
  for (let i = 0; i < m.length; ++i) {
    if (m[i] <= r[i]) continue
    const lo = m.map((_, j) => j === i ? r[j] + 1 : 0)
    const hi = m.map((u, j) => j < i ? Math.min(u, r[j]) : u)
    const v = [...lo]
    while (true) {
      yield [...v]
      let j = 0
      while (j < v.length && v[j] === hi[j]) {
        v[j] = lo[j]
        ++j
      }
      if (j === v.length) break
      ++v[j]
    }
  }
}

export function check(decls: Decl[], old: Row[], next: Row[], pattern: Sig, exclude: Sig = []) {
  const path = new Map<string, string[]>([["Any", ["Any"]]])
  const open = new Set(["Any"])
  for (const t of decls) {
    if (!t.name || /[,+]/.test(t.name) || path.has(t.name) || !open.has(t.parent))
      throw Error("Expected a new atom under an earlier open parent")
    path.set(t.name, [t.name, ...path.get(t.parent)!])
    if (t.open) open.add(t.name)
  }
  const known = (s: string) => path.has(s)
  if (!pattern.every(known) || !exclude.every(known)) throw Error("Unknown pattern or exclusion")
  function table(rows: Row[]) {
    const result = new Map<string, Row>()
    for (const row of rows) {
      const k = key(row.sig)
      if (row.sig.length !== pattern.length || !row.sig.every(known) || result.has(k))
        throw Error("Bad signature or duplicate in one version")
      result.set(k, row)
    }
    return result
  }
  const a = table(old), b = table(next)
  const failures: Failure[] = []
  let corners = 0, blocked = 0

  function inspect(row: Row, edit: "remove" | "add") {
    const paths: string[][] = []
    for (let i = 0; i < pattern.length; ++i) {
      const s = row.sig[i], t = pattern[i]
      const u = path.get(s)!.includes(t) ? s : path.get(t)!.includes(s) ? t : null
      if (u === null || exclude.some(z => path.get(u)!.includes(z))) return
      // An open bound always has room for a new direct child, written +Name.
      const chain = path.get(u)!
      paths.push(open.has(u) ? ["+" + u, ...chain] : chain)
    }
    ++corners
    const tuple = (v: number[]) => v.map((k, i) => paths[i][k])
    const index = (s: Sig) => s.map((u, i) => paths[i].indexOf(u))
    const call = paths.map(p => p[0])
    const r = index(row.sig)
    const m = paths.map(p => p.length - 1)
    for (const other of old) {
      const v = index(other.sig)
      if (v.every(j => j >= 0)) v.forEach((j, i) => { m[i] = Math.min(m[i], j) })
    }
    if (edit === "remove") {
      if (m.every((j, i) => j === r[i]))
        failures.push({ edit, row, call, winner: row.sig, client: null })
      return
    }

    const bad = volume(m) - volume(m.map((j, i) => Math.min(j, r[i])))
    if (!bad) return
    const free = (s: Sig) => a.has(key(s)) || !b.has(key(s))
    function report(winner: Sig) {
      failures.push({ edit, row, call, winner, client: a.has(key(winner)) ? null : winner })
    }
    if (free(tuple(m))) return report(tuple(m))

    // Another addition has reserved m. Count only new-only signatures
    // inside [call,m] that are too broad in at least one slot of r.
    let taken = 0n
    for (const [k, other] of b) {
      if (a.has(k)) continue
      const v = index(other.sig)
      if (v.every((j, i) => 0 <= j && j <= m[i]) && v.some((j, i) => j > r[i])) ++taken
    }
    if (taken === bad) {
      ++blocked
      return
    }
    for (const v of outside(m, r)) if (free(tuple(v))) return report(tuple(v))
    throw Error("Box count disagrees with witness search")
  }
  for (const [k, row] of a) if (b.get(k)?.id !== row.id) inspect(row, "remove")
  for (const [k, row] of b) if (!a.has(k)) inspect(row, "add")
  return { safe: failures.length === 0, failures, corners, blocked }
}

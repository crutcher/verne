// A textual sample. Compare bare type names within each package.
// Count simple heads separately. No code is loaded or expanded.
import { readdirSync, existsSync } from "node:fs"
import { join } from "node:path"

const versions = ["1.10.11", "1.11.9", "1.12.6", "1.13.5", "1.14.0-rc2"]
const root = process.env.JULIA_INSTALLS ?? join(process.env.HOME!, ".local/opt")
type Head = { pkg: string, args: string[], origin: string }
function snapshot(v: string) {
  const cwd = join(root, "julia-" + v, "share/julia/stdlib", "v" + v.split(".").slice(0, 2).join("."))
  const dirs = readdirSync(cwd).sort().map(x => x + "/src").filter(d => existsSync(join(cwd, d)))
  const res = Bun.spawnSync(["rg", "-j", "1", "-n", "-g", "*.jl", "--sort", "path",
    "^(?:(?:function )?Base\\.\\w+!?\\(|(?:(?:Base\\.)?@kwdef )?(?:mutable )?struct )", ...dirs], { cwd })
  if (!res.success) throw Error(res.stderr.toString())
  const heads = new Map<string, Head>(), structs = new Set<string>(), plain = new Set<string>()
  let seen = 0, parsed = 0
  for (const line of res.stdout.toString().trimEnd().split("\n")) {
    const [, file, n, src] = /^([^:]+):(\d+):(.*)$/.exec(line)!
    const pkg = file.split("/")[0]
    const decl = /^(?:(?:Base\.)?@kwdef )?(?:mutable )?struct (\w+)(\{|\s+<:|\s*(?:#.*)?$|\s+end\b)/.exec(src)
    if (decl) {
      structs.add(pkg + "/" + decl[1])
      if (decl[2] !== "{") plain.add(pkg + "/" + decl[1])
    }
    if (!/^(?:function )?Base\.\w+!?\(/.test(src)) continue
    ++seen
    const m = /^(function )?Base\.(\w+!?)\(([^()]*)\)(.*)$/.exec(src)
    if (!m || (m[1] ? !/^\s*(?:#.*)?$/.test(m[4]) : !/^\s*=(?!=|>)/.test(m[4]))) continue
    const slots = m[3].split(",").map(s => s.trim())
    if (!slots.every(s => /^(?:\w+|\w*::\w+)$/.test(s))) continue
    const args = slots.map(s => s.split("::")[1] ?? "Any")
    ++parsed
    heads.set(pkg + "/" + m[2] + "/" + args.join(","), { pkg, args, origin: file + ":" + n })
  }
  console.log(v, dirs.length, "source dirs,", seen, "heads,", parsed, "simple,", heads.size, "distinct")
  return { heads, structs, plain }
}

type Snapshot = ReturnType<typeof snapshot>
const counts = () => ({ total: 0, local: 0, plain: 0, exclusive: 0 })
const added = counts(), removed = counts()
const groups = new Map<string, boolean>()
const packages = new Map<string, boolean>()
function delta(label: string, side: Snapshot, other: Snapshot, sum: ReturnType<typeof counts>) {
  const here = counts()
  for (const [k, h] of side.heads) {
    if (other.heads.has(k)) continue
    const names = h.args.map(t => h.pkg + "/" + t).filter(t => side.structs.has(t))
    const pkg = label.slice(0, -1) + "/" + h.pkg
    const group = pkg + "/" + k.split("/")[1]
    groups.set(group, (groups.get(group) ?? true) && names.length > 0)
    packages.set(pkg, (packages.get(pkg) ?? true) && names.length > 0)
    const exclusive = names.some(t => !other.structs.has(t))
    const plain = names.some(t => side.plain.has(t))
    ++here.total
    if (names.length) ++here.local
    if (plain) ++here.plain
    if (exclusive) ++here.exclusive
    if (process.argv.includes("--list"))
      console.log(label, k, h.origin, names.join(",") || "-", plain, exclusive)
  }
  for (const k of ["total", "local", "plain", "exclusive"] as const) sum[k] += here[k]
  console.log(label, here.total, here.local, here.plain, here.exclusive)
}

let previous: Snapshot | undefined
for (const version of versions) {
  const current = snapshot(version)
  if (previous) {
    delta(version + "+", current, previous, added)
    delta(version + "-", previous, current, removed)
  }
  previous = current
}
console.log({ added, removed })
for (const [label, map] of [["package and function", groups], ["package", packages]] as const)
  console.log(label, "per transition,", Array.from(map.values()).filter(Boolean).length, "of", map.size, "all local")

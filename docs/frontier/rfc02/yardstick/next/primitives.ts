/** bun primitives.ts BINARY YARDSTICK TABLE.tsv > primitives.tsv : which primitives and kinds of statement RFC 02's evaluator went through when it ran each program,
 *  and which of them BINARY has a name for. YARDSTICK has `reach/` (yardstick.py reach) and `definition/`; TABLE is a table of the yardstick, and only what is `right` in it counts. */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const [bin, Y, TABLE] = process.argv.slice(2) as [string, string, string];
const names = [Y + "/definition/Names.antt", Y + "/definition/src/Names.antt"].find(existsSync)!, text = readFileSync(names, "utf8");
const cons = (d: string) => [...text.split(`pub data ${d} : Type 0 where\n`)[1]!.split(/\n\n|\n--/)[0]!.matchAll(/^  (\S+) : /gm)].map(m => m[1]!);
const name = new Map<number, [string, string]>();
for (const [base, d] of [[1000, "Builtin"], [2000, "Intrinsic"], [3000, "Foreign"]] as const) cons(d).forEach((c, i) => c !== "other" && name.set(base + i, [d, c]));
const TMP = join(mkdtempSync(join(tmpdir(), "primitives-")), "p.jl");
const FORMS = ["eval", "assign", "goto", "gotoifnot", "return", "enter", "enter with a scope", "leave", "pop_exception", "newvar", "latestworld", "skip", "call next", "wait"];
const RHS = ["arg", "call", "new", "splatnew", "ccall", "cfunction", "closure", "isdefined", "the_exception", "copyast", "boundscheck", "preserve"];
const COMES = ["gives", "calls", "enters", "returns", "becomes", "asks", "rethrows", "chooses", "switches", "ends", "threw", "stopped"];
const right = new Set(readFileSync(TABLE, "utf8").trim().split("\n").map(l => l.split("\t")).filter(r => r[2] === "right").map(r => r[0]!));
const programs = new Map<string, number>(), add = (k: string) => programs.set(k, (programs.get(k) ?? 0) + 1); let n = 0;
for (const f of readdirSync(Y + "/reach").filter(f => f.endsWith(".json"))) {
  const id = f.slice(0, -5); if (!right.has(id)) continue; n++;
  const seen = new Set<string>();
  for (const k of Object.keys(JSON.parse(readFileSync(`${Y}/reach/${f}`, "utf8"))).map(Number)) {
    const c = name.get(k % 10000); if (c) seen.add(c.join(" "));
    const fo = Math.floor(k / 1e4) % 100, r = Math.floor(k / 1e6) % 100, w = Math.floor(k / 1e8) % 100;
    if (fo) seen.add("statement " + FORMS[fo - 1]); if (r) seen.add("value of " + RHS[r - 1]); if (w) seen.add("outcome " + COMES[w - 1]);
  }
  seen.forEach(add);
}
const as: Record<string, string> = { egal: "===", issubtype: "<:", subtype: "<:" };
const has = (kind: string, c: string) => {
  const asks = kind === "Intrinsic" ? ["Core.Intrinsics." + c] : [`Core.${as[c] ? `:(${as[c]})` : c}`, `(${as[c] ?? c})`];
  for (const a of asks) { writeFileSync(TMP, `x = ${a}\n`); if (spawnSync(bin, [TMP]).status === 0) return true; }
  return false;
};
const rows = [...programs].sort((a, b) => b[1] - a[1]).map(([k, c]) => { const [kind, x] = [k.slice(0, k.indexOf(" ")), k.slice(k.indexOf(" ") + 1)]; return [kind, x, c, kind === "Builtin" || kind === "Intrinsic" ? (has(kind, x) ? "yes" : "no") : ""] as const; });
console.log("kind\tname\tprograms\tnamed in the binary");
console.log(rows.map(r => r.join("\t")).join("\n"));
console.error(n, "programs");

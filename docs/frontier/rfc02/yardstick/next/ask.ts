/** bun ask.ts BINARY RECORDS FORMS.tsv RESULTS.tsv OUT : asks BINARY (verne) every form, value and call that the recorded programs use, each by itself,
 *  and writes what it refuses: OUT/blockers.tsv, by blocker, and OUT/blocked.json, by program.
 *  JULIA names the reference Julia. RECORDS is record.ts's folder, FORMS what forms.jl printed, and RESULTS has for each program `ID<TAB>right|refused|wrong` under the same BINARY. */
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { forms } from "./forms";
const [bin, REC, FORMS, RESULTS, OUT] = process.argv.slice(2) as [string, string, string, string, string];
const hash = (s: string | Buffer) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const D = `${OUT}/ask-${hash(readFileSync(bin))}`; mkdirSync(D, { recursive: true });
const kept = D + "/said.json", said: Record<string, string> = existsSync(kept) ? JSON.parse(readFileSync(kept, "utf8")) : {};

type Value = { type: string; text: string };
type Need = { kind: "form"; name: string } | { kind: "call"; name: string; types: string; probe: string; values: Value[] };
const needs = new Map<string, Need[]>(), ended = new Map<string, string>();
const un = (s: string) => s.replace(/\\t/g, "\t");
for (const f of readdirSync(REC).filter(f => /^\w+\.tsv$/.test(f))) {
  const id = f.slice(0, -4), list: Need[] = [];
  for (const l of readFileSync(`${REC}/${f}`, "utf8").split("\n")) {
    const [k, name = "", types = "", probe = "", ...vs] = l.split("\t");
    if (k === "form" || /^(Base\.Docs\.|Dict\{Symbol, Any\}|Core\.|Main\.)/.test(name)) continue;
    if (k === "call") list.push({ kind: "call", name, types, probe, values: vs.map(v => { const [type = "", text = ""] = v.split("\x1f"); return { type, text }; }) });
    else if (k === "end") ended.set(id, name);
  }
  // The surface says some calls in another way than their name and arguments
  const power = list.some(n => n.kind === "call" && n.name === "Base.literal_pow");
  const kept: Need[] = [];
  for (const n of list) {
    if (n.kind === "form") { kept.push(n); continue; }
    const v = n.values;
    if (power && /^Val\{\d+\}$/.test(n.name) || n.name === "getproperty" && v[0]?.type === "Module") continue;
    if (n.name === "Base.literal_pow") { const k = /Val\{(-?\d+)\}/.exec(n.probe + " " + v[2]?.text)?.[1] ?? "2"; n.name = "^"; n.values = v.slice(1, 2); n.probe = v[1]?.text ? `(${v[1]!.text})^${k}` : ""; }
    else if (n.name === "Base.indexed_iterate") { if (v.length > 2) continue; n.name = "destructuring"; n.values = v.slice(0, 1); n.probe = v[0]?.text ? `q, = ${v[0]!.text}` : ""; }
    else if (/^NamedTuple\{\(/.test(n.name)) { n.name = "NamedTuple"; n.probe = "(; a = 1)"; n.values = []; }
    else if (/^[^\w(:]+$/.test(n.name) && n.name !== "=>" && v.length === 2 && v.every(x => x.text)) n.probe = /^-/.test(v[0]!.text) || /^-/.test(v[1]!.text) || n.name === "^" ? `(${n.name})(${v[0]!.text}, ${v[1]!.text})` : n.probe;
    kept.push(n);
  }
  needs.set(id, kept);
}
for (const l of readFileSync(FORMS, "utf8").trim().split("\n")) { const [id, f] = l.split("\t"); needs.get(id!)?.push({ kind: "form", name: f!.replace(/^macro var"(.*)"$/, "macro $1") }); }
const exported = new Set(spawnSync(process.env.JULIA ?? "julia", ["--startup-file=no", "-e", "for m in (Base, Core), n in names(m); println(n); end"]).stdout.toString().split("\n"));
// Types without a literal, by an expression that makes one
const made: Record<string, string> = { GenericIOBuffer: "IOBuffer()", Regex: 'r"a"', RegexMatch: 'match(r"a", "a")', SubString: 'SubString("ab", 1, 1)', Dict: 'Dict(1 => 2)', Set: "Set([1])", Expr: ":(a + b)", QuoteNode: "QuoteNode(1)",
  RefValue: "Ref(1)", Module: "Base", Array: "[1;;; 2]", Base: "Base", Tuple: "()", VersionNumber: 'v"1.0"', Some: "Some(1)", CartesianIndex: "CartesianIndex(1, 2)", CartesianIndices: "CartesianIndices((2, 2))", OneTo: "Base.OneTo(3)",
  SubArray: "view([1, 2], 1:1)", BitVector: "[true, false] .& true", BitArray: "trues(2)", Task: "Task(() -> 1)", Channel: "Channel(1)", Cmd: "`a`", ReentrantLock: "ReentrantLock()", IOContext: "IOContext(stdout)", TTY: "stdout", DevNull: "devnull", IOStream: "stdout",
  Memory: "Memory{Int}(undef, 1)", StepRangeLen: "0.0:0.5:1.0", LinRange: "LinRange(0, 1, 3)", Reverse: "Iterators.reverse(1:3)", Zip: "zip(1:2, 1:2)", Enumerate: "enumerate(1:2)", Complex: "1.0 + 2.0im", BigFloat: "big(1.0)", BigInt: "big(1)", Generator: "(x for x in 1:2)",
  Rational: "1//2", IdDict: "IdDict(1 => 2)", Pair: "1 => 2", UnitRange: "1:2", StepRange: "1:2:5", NamedTuple: "(; a = 1)", MethodError: "MethodError(+, (1,))", ErrorException: 'ErrorException("a")', Symbol: ":a", String: '"a"', Broadcasted: "Base.broadcasted(+, [1], 1)" };
const show1 = (e: string) => /^(for |q = |q, = )/.test(e) ? e : "x = " + e;
const texts = new Set<string>();
const text = (s: string) => (texts.add(s), s);
const wants = [...needs.values()].flat();
for (const n of wants) if (n.kind === "form") { const p = forms[n.name]; if (p) text(p); }
else {
  if (n.probe) text(show1(un(n.probe)));
  text("x = (" + n.name.replace(/^broadcast /, "").replace(/ with keywords$/, "") + ")");
  for (const v of n.values) { if (v.text) text("x = " + v.text); else if (made[v.type.replace(/\{.*/, "")]) text("x = " + made[v.type.replace(/\{.*/, "")]!); }
}
const todo = [...texts].filter(t => !(t in said)); let next = 0;
await Promise.all(Array.from({ length: 10 }, async () => {
  while (next < todo.length) {
    const t = todo[next++]!, file = `${D}/${hash(t)}.jl`; writeFileSync(file, t.replace(/\\n(?=[^"]*$)/g, "\\n") + "\n");
    said[t] = await new Promise<string>(done => {
      const p = spawn("nice", ["-n", "19", "prlimit", `--as=${3 * 2 ** 30}`, "--core=0", "timeout", "-s", "KILL", "20", bin, file], { stdio: ["ignore", "ignore", "pipe"] });
      let e = ""; p.stderr.on("data", d => { if (e.length < 4000) e += d; });
      p.on("close", c => done(c === 0 ? "ok" : /not supported by verne yet(?: \[(R\d+)\])?/.test(e) ? "refused " + (/\[(R\d+)\]/.exec(e)?.[1] ?? "") : c === 137 ? "long" : "ends: " + e.slice(0, 160).replace(/\s+/g, " ")));
    });
  }
}));
writeFileSync(kept, JSON.stringify(said));
const lacks = (s: string | undefined) => { if (s === undefined) return false; if (s.startsWith("refused")) return true; const u = /UndefVarError: `([^`]+)`/.exec(s); return !!u && (exported.has(u[1]!) || s.includes("not defined in `Base")); };

const cls = new Map(readFileSync(RESULTS, "utf8").trim().split("\n").map(l => l.split("\t") as [string, string]));
const plain = (t: string) => t.replace(/\{.*/, "");
const detail = new Map<string, Map<string, number>>();
const blockersOf = (id: string) => {
  const bs = new Set<string>(), unknown = new Set<string>();
  for (const n of needs.get(id) ?? []) {
    if (n.kind === "form") { const p = forms[n.name]; if (!p) unknown.add("form " + n.name); else if (lacks(said[p])) bs.add("form: " + n.name); continue; }
    let held = false;
    for (const v of n.values) {
      const t = v.text || made[plain(v.type)];
      if (!t) { if (!/^(own|Function|Type|Module|Syntax|CodeInfo|SimpleVector)/.test(v.type)) unknown.add("value " + plain(v.type)); held = true; continue; }
      if (lacks(said["x = " + t])) { bs.add("value: " + (/^(Vector|Matrix|Tuple)/.test(v.type) ? v.type : plain(v.type))); held = true; }
    }
    const bare = n.name.replace(/^broadcast /, "").replace(/ with keywords$/, "");
    const name = lacks(said["x = (" + bare + ")"]), call = n.probe !== "" && !held ? lacks(said[show1(un(n.probe))]) : undefined;
    if (name && call !== false || call) { const b = (call && !name ? "method: " : "name: ") + n.name; bs.add(b); const m = detail.get(b) ?? new Map(); m.set(n.types, (m.get(n.types) ?? 0) + 1); detail.set(b, m); }
  }
  return { bs, unknown };
};
const count = { right: [0, 0], refused: [0, 0], other: [0, 0] }; const blocked = new Map<string, Set<string>>(), falsely = new Map<string, number>(), unexplained: string[] = [], unk = new Map<string, number>();
for (const id of needs.keys()) {
  const c = cls.get(id), { bs, unknown } = blockersOf(id), k = c === "right" ? "right" : c === "refused" ? "refused" : "other";
  count[k][0]++; if (bs.size) count[k][1]++;
  if (k === "right") for (const b of bs) falsely.set(b, (falsely.get(b) ?? 0) + 1);
  if (k === "refused") { if (bs.size) blocked.set(id, bs); else unexplained.push(id); for (const u of unknown) unk.set(u, (unk.get(u) ?? 0) + 1); }
}
const top = (m: Map<string, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v} ${k}`).join("; ");
console.log(texts.size, "questions asked;", Object.values(said).filter(s => s.startsWith("refused")).length, "refused,", Object.values(said).filter(s => /UndefVarError/.test(s)).length, "a name that is missing");
console.log("programs, and with a blocker: right", count.right, "refused", count.refused, "other", count.other);
console.log("blockers in programs that run right (should be none):", top(falsely, 25));
console.log("unexplained:", unexplained.length, unexplained.slice(0, 30).join(" "));
writeFileSync(OUT + "/unexplained.txt", unexplained.map(id => id + "\t" + (needs.get(id) ?? []).map(n => n.kind === "form" ? "form " + n.name : n.name + "(" + n.types + ") " + (said[show1(un(n.probe))] ?? "not asked")).join(" | ")).join("\n"));
console.log("not asked:", top(unk, 30));
const programs = new Map<string, string[]>(), alone = new Map<string, number>();
for (const [id, bs] of blocked) for (const b of bs) { programs.set(b, [...programs.get(b) ?? [], id]); if (bs.size === 1) alone.set(b, (alone.get(b) ?? 0) + 1); }
const rows = [...programs].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
writeFileSync(OUT + "/blockers.tsv", "blocker\tprograms\talone\texample\targument types\n" + rows.map(([b, ids]) => [b, ids.length, alone.get(b) ?? 0, ids.sort()[0], top(detail.get(b) ?? new Map(), 4)].join("\t")).join("\n") + "\n");
writeFileSync(OUT + "/blocked.json", JSON.stringify([...blocked].map(([id, b]) => [id, [...b]])));
const sizes = [...blocked.values()].map(b => b.size).sort((a, b) => a - b);
console.log("blockers of a program, quartiles:", sizes[sizes.length >> 2], sizes[sizes.length >> 1], sizes[(sizes.length * 3) >> 2], " with one:", sizes.filter(s => s === 1).length);
console.log(OUT + "/blockers.tsv", rows.length, "blockers");

#!/usr/bin/env bun
/**
 * The packet's 116 functions, one line each, joined with what our lanes know about them; and the counts.
 *
 *     bun docs/frontier/verified-base/join.ts [--out FILE]
 *
 * Reads, all beside this script: `calls.tsv` (a trial and an edge call for each function), `scenarios/*.tsv` (what
 * `source.ts` said, once for `main` as it is and once for each set of gaps closed), `definition.tsv` (our definition
 * on the same calls), `theorems.tsv` (our scripts on the trial calls), `known-theorems.tsv` and `melt.tsv` (read in
 * the lanes' reports). Writes `join.tsv` and prints the counts. "Right" is right for the trial and the edge call, on
 * both evaluators, with the same output as rc1.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const HERE = import.meta.dir;
const table = (file: string): Record<string, string>[] => {
  const p = join(HERE, file);
  if (!existsSync(p)) return [];
  const [head, ...rows] = readFileSync(p, "utf8").trimEnd().split("\n").map((l) => l.split("\t"));
  return rows.map((r) => Object.fromEntries(head!.map((h, i) => [h, r[i] ?? ""])));
};
const byKey = (rows: Record<string, string>[]) => new Map(rows.map((r) => [r.key!, r]));

const calls = table("calls.tsv");
const scenarios = existsSync(join(HERE, "scenarios"))
  ? readdirSync(join(HERE, "scenarios")).filter((f) => f.endsWith(".tsv")).map((f) => f.slice(0, -4)).sort((a, b) => (a === "main" ? -1 : b === "main" ? 1 : a < b ? -1 : 1))
  : [];
const ran = new Map(scenarios.map((s) => [s, byKey(table(`scenarios/${s}.tsv`))]));
const definition = byKey(table("definition.tsv"));
const theorems = byKey(table("theorems.tsv"));
const known = byKey(table("known-theorems.tsv"));
const melt = byKey(table("melt.tsv"));

const both = (r: Record<string, string> | undefined) => (r ? r.trial === "right" && (r.edge === "right" || r.edge === "") : false);

/** What stops the call first on `main` with the stand-in off, in words: the method's own text, then what lies below it. */
function obstacle(r: Record<string, string> | undefined): string {
  if (!r) return "?";
  if (both(r)) return "";
  const worst = r.trial === "right" ? r.edge! : r.trial!;
  const stops = (r.stops ?? "").split(";").filter(Boolean);
  const bare = worst.match(/^undefined (\S+)/);
  if (bare) return /_int$|^Intrinsics$/.test(bare[1]!) ? "an intrinsic by its bare name" : `a function the prelude lacks: ${bare[1]}`;
  const why = (s: string): string | undefined => {
    const [at, code] = [s.slice(0, s.lastIndexOf(" ")), s.slice(s.lastIndexOf(" ") + 1)];
    if (/^base\/int\.jl:3[0-9]-/.test(at)) return "`Union{X...}` (#2787)";
    if (code === "R1504") return "`where` in the prelude (R1504)";
    if (code === "R10000") return "a C call, `@eval` or an expression that Base's text may not have (R10000)";
    if (code === "missing") return "a type of Core or Base that the prelude lacks";
    return undefined;
  };
  const note = r.note ?? "";
  if (/^refused R1507/.test(worst) && new RegExp(`(nomethod|nofn) ${r.name!.replace(/\W/g, "\\$&")}(;|$)`).test(note) && /^[A-Z]/.test(r.name!)) return "a constructor of a builtin type makes a new function";
  if (/^refused R1507/.test(worst) && /^gaveup/.test(note)) return "the choice of a method gives up";
  const own = stops.filter((s) => s.startsWith(r.method + " "));
  if (/^unloaded/.test(worst)) {
    for (const s of [...own.filter((s) => !s.endsWith("thrown")), ...stops]) { const w = why(s); if (w) return w; }
    return `the method's text: ${worst.replace("unloaded ", "")}`;
  }
  for (const s of stops) { const w = why(s); if (w) return w; }
  const low = note.match(/hostfail (\S+?)(;|$)/);
  if (low) return `a primitive or stand-in below it refuses: ${low[1]}`;
  return `the body: ${worst.replace(/^refused none$/, "refused, no code")}`;
}

function theorem(key: string): string {
  const t = theorems.get(key);
  const k = known.get(key);
  const old = k ? `${k.method === "other" ? `another method (${k.arguments}): ` : ""}${k.read}` : "";
  if (t?.verdict === "whole") return old ? `yes; ${old}` : "yes";
  if (k && k.method !== "other") return `yes, by a lane: ${old}`;
  const no = t ? `no: ${t.verdict}` : "not tried";
  return old ? `${no}; ${old}` : no;
}

const head = ["key", "name", "call", "method", "today", "theorem", "melts", "definition", "obstacle", "next", ...scenarios];
const rows = calls.map((c) => {
  const m = ran.get("main")?.get(c.key!);
  const d = definition.get(c.key!);
  const w = melt.get(c.key!);
  return [c.key!, c.name!, c.trial!, m?.method ?? "", m?.today ?? "", theorem(c.key!),
    w ? `${w.method === "other" ? `another method (${w.arguments}): ` : ""}${w.melts}` : "not tried",
    d ? (d.trial === "right" && d.edge === "right" ? "right" : `${d.trial}/${d.edge}`) : "?",
    obstacle(m), obstacle(ran.get("all")?.get(c.key!)), ...scenarios.map((s) => { const r = ran.get(s)!.get(c.key!); return !r ? "?" : both(r) ? "right" : r.trial === "right" ? `edge ${r.edge}` : r.trial!; })];
});
const args = process.argv.slice(2);
const out = args[args.indexOf("--out") + 1];
const text = [head, ...rows].map((r) => r.map((x) => x.replace(/[\t\n]/g, " ")).join("\t")).join("\n") + "\n";
writeFileSync(args.includes("--out") ? out! : join(HERE, "join.tsv"), text);

const count = (f: (r: string[]) => boolean) => rows.filter(f).length;
console.log(`functions ${rows.length}`);
const at = (n: string) => head.indexOf(n);
const tally = (n: string) => { const c = new Map<string, number>(); for (const r of rows) c.set(r[at(n)]!, (c.get(r[at(n)]!) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1]); };
console.log("today on main:", tally("today").map(([k, v]) => `${k} ${v}`).join(", "));
console.log("our definition right:", count((r) => r[at("definition")] === "right"));
console.log("a theorem for the trial call's method:", count((r) => r[at("theorem")]!.startsWith("yes")), "; tried and none:", count((r) => r[at("theorem")]!.startsWith("no:")), "; not tried:", count((r) => r[at("theorem")]!.startsWith("not")));
console.log("melts, the trial call's method:", count((r) => /^yes/.test(r[at("melts")]!)), "; no:", count((r) => /^no:/.test(r[at("melts")]!)), "; another method:", count((r) => /^another/.test(r[at("melts")]!)));
for (const s of scenarios) console.log(`right from source, ${s}:`, count((r) => r[at(s)] === "right"));
for (const [n, t] of [["obstacle", "first obstacles on main"], ["next", "first obstacles with all six closed"]] as const) {
  console.log(`${t}:`);
  for (const [k, v] of tally(n)) if (k) console.log(`  ${v}\t${k}`);
}

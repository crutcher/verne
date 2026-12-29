import { location } from "./project";
import type { propose } from "./proof";

type Table = ReturnType<typeof propose>["table"];
type Row = Table[number];

function route(r: Row) {
  const [kind, index, , site] = r.route.split(" ");
  if (kind === "source" && site) return location(site);
  if (kind === "unbound") return "Name lookup";
  if (kind === "direct" || kind === "rejected") return index === "0" ? "Call" : "Builtin " + index;
  return "Undetermined";
}

function result(r: Row) {
  if (r.stop === "R2500" || r.stop === "unsupported") {
    const why = r.stop === "R2500" ? "Missing name" : "Unsupported call to";
    const name = r.meaning.match(/(`[^`]+`)/)?.[1] ?? "`" + r.name + "`";
    const at = r.meaning.match(/ in body .+/)?.[0] ?? "";
    return why + " " + name + at;
  }
  if (r.stop || !r.match) return r.meaning;
  const t: Record<string, string> = { bool: "Bool", int: "Int64", "fixed u8k": "UInt8", chr: "Char" };
  return r.match.ctor === "tuple" ? r.meaning : r.meaning + " (" + t[r.match.ctor] + ")";
}

export function report(table: Table, proof: string) {
  const lines = new Map<string, number>();
  proof.split("\n").forEach((s, i) => {
    const id = s.match(/^pub (\w+) :/)?.[1];
    if (id) lines.set(id, i + 1);
  });
  const seen = new Map<string, { row: Row; links: string[] }>();
  for (const row of table) {
    const key = row.name + "(" + row.signature.replaceAll(" ", ", ") + ")";
    const entry = seen.get(key) ?? { row, links: [] };
    if (entry.row.route !== row.route || result(entry.row) !== result(row)) throw Error("Inconsistent " + key);
    if (row.id && !lines.has(row.id)) throw Error("No proof for " + key);
    entry.links.push(row.id ? "[" + row.id + "](Rows.antt#L" + lines.get(row.id) + ")" : "—");
    seen.set(key, entry);
  }
  const groups = [
    ["Returned through Julia source", "The evaluator entered the method at the given line and it returned."],
    ["Answered by a builtin", "These calls returned directly. No Julia method body ran at entry."],
    ["Julia’s MethodError", "The call raised the indicated language exception in Verne. A file line marks entry into Julia code."],
    ["Stopped in Verne", "A name was missing (R2500) or a call was unsupported. These rows give no answer for full Julia."],
    ["No theorem", "The search could not describe a uniform answer."],
  ];
  const rows = groups.map(() => [] as string[]);
  for (const [key, { row: r, links }] of seen) {
    const i = !r.id ? 4 : r.stop === "MethodError" ? 2 : r.stop ? 3 : r.route.startsWith("source ") ? 0 : 1;
    const name = key.replaceAll("|", "\\|");
    rows[i]!.push(`| \`${name}\` | ${result(r).replaceAll("|", "\\|")} | ${route(r)} | ${links.join(", ")} |`);
  }
  const totals = rows.map((g, i) => g.length + " " + ["returned through Julia source", "answered by a builtin", "raised MethodError", "stopped in Verne", "unproved"][i]).filter((_, i) => rows[i]!.length);
  console.log(seen.size + " signatures. " + totals.join(", "));
  return `# What each call does in Verne’s small Base

${seen.size} distinct combinations of written name and argument types from ${table.length} requests. ${totals.join(", ")}.
Each linked theorem covers **every input** of that signature. Two links mark a repeated request.
The first section gives the successful calls through Julia code. File lines refer to the
Julia Base source pins in the small prelude. See the [scope and command](README.md).

Read x, y and z as arguments in order. For tuple searches, typeof(…) names the predicate. The tuple is
(x, y), indexed from 1. In numbers, false means 0 and true means 1. For an integer t, signed(t)
is its residue modulo 2⁶⁴ in −2⁶³…2⁶³−1. Char uses its packed 32-bit word, including malformed
words. For a valid character the isdigit test means ASCII digits 0 through 9. For malformed words,
use the interval shown. An overflow pair gives the wrapped result followed by a Bool.
` + rows.map((group, i) => !group.length ? "" : `
## ${groups[i]![0]} (${group.length})

${groups[i]![1]}

| Julia signature | Result for every input | Entry | Proof |
|---|---|---|---|
${group.join("\n")}
`).join("");
}

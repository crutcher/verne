#!/usr/bin/env bun
// How the rule's words agree with the table's states.
//
//   bun score.ts [RULE.tsv] [TABLE.tsv]
import { join } from "node:path";

const at = join(import.meta.dir, "out/1.14.0-rc2");
const [rule = join(at, "RULE.tsv"), table = join(at, "TABLE.tsv")] = process.argv.slice(2);
const read = async (f: string) => (await Bun.file(f).text()).trimEnd().split("\n").map(l => l.split("\t"));
const rules = await read(rule);
const plain = (s: string) => s.replace(/^.*\.(?=[a-z_])/i, "").replace(/\{.*/, "");
const counts = new Map<string, string[]>();
for (const r of (await read(table)).slice(1)) {
    if (r[4] !== "method") continue;
    const line = parseInt(r[1]);
    // the method's line is the definition's first, at most a few lines before the mark
    const own = rules.filter(x => x[0] === r[0] && +x[1] <= line && +x[1] >= line - 4).sort((a, b) => +b[1] - +a[1]);
    // or on the line before the method's own
    const x = own.find(x => plain(x[2]) === plain(r[2])) ?? own[0] ?? rules.find(x => x[0] === r[0] && +x[1] === line + 1);
    const k = `${x ? x[9] : "no method"}\t${r[9]}`;
    counts.set(k, [...counts.get(k) ?? [], `${r[2]}:${r[1]}`]);
}
for (const [k, v] of [...counts].sort()) console.log(`${k}\t${v.length}\t${v.length < 13 ? v.join(" ") : ""}`);

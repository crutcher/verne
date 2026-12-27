#!/usr/bin/env bun
/**
 * Writes `theorems.tsv` and `definition.tsv` for join.ts from what our trunk's scripts said.
 *
 *     bun docs/frontier/verified-base/collect.ts LOGS TABLE
 *
 * LOGS: the output of `unknown-inputs/blind-20/count.ts` on `theorems-lot.txt` (300 s a call, five at once; its lot is
 * replaced by this one), several files separated by commas, where a later one wins: calls without an answer ran
 * again with 900 s. TABLE: `table.tsv` of `evaluator/count.ts programs DIR`, where DIR holds each call of `calls.tsv`
 * as a program, `KEY.jl` and `KEY-edge.jl`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const D = import.meta.dir;
const [logs, table] = process.argv.slice(2) as [string, string];
const lines = (f: string) => readFileSync(f, "utf8").trimEnd().split("\n");
const key = new Map(lines(join(D, "theorems-lot.txt")).filter((l) => !l.startsWith("#")).map((l) => l.split("\t")).map((f) => [f[0]!, f[4]!]));
const rows = new Map<string, string[]>();
for (const f of logs.split(",")) for (const l of lines(f)) {
  const m = l.match(/^(\d+) (.+?\)) ([\d.]+) (.*)$/);
  if (m) rows.set(key.get(m[1]!) ?? `?${m[1]}`, [m[2]!, m[4]!.replace(/\s+/g, " ").slice(0, 140), m[3]!]);
}
writeFileSync(join(D, "theorems.tsv"), ["key\tcall\tverdict\tseconds", ...[...rows].map(([k, r]) => [k, ...r].join("\t"))].join("\n") + "\n");
const ran = new Map(lines(table).map((l) => l.split("\t")).map((f) => [f[1]!, [f[2]!, f[4] ?? ""]]));
const keys = [...ran.keys()].filter((k) => !k.endsWith("-edge")).sort();
writeFileSync(join(D, "definition.tsv"), ["key\ttrial\tedge\tnote", ...keys.map((k) => [k, ran.get(k)![0], ran.get(`${k}-edge`)?.[0] ?? "?", ran.get(k)![1] || (ran.get(`${k}-edge`)?.[1] ?? "")].join("\t"))].join("\n") + "\n");
console.log(`theorems ${rows.size}, whole ${[...rows.values()].filter((r) => r[1] === "whole").length}; definition ${keys.length}`);

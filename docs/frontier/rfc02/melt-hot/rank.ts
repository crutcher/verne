// Rank only on the profile set. Keep every move in the denominator.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { profileOf, type Method, type Profile } from "./profile";
import { samples, previous, type Sample } from "./sample";

export const w = process.env.EVAL_WORK!;
export const sorted = <T extends { moves: number; name: string }>(a: T, b: T) =>
  b.moves - a.moves || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
export const pct = (n: number, d: number) => (100 * n / d).toFixed(4);
export function table(file: string, header: string, rows: unknown[][]) {
  const data = [header.split(" "), ...rows].map(row => {
    assert(row.length === header.split(" ").length);
    return row.map(x => String(x).replace(/[\t\n\r]/g, " ")).join("\t");
  });
  writeFileSync(file, data.join("\n") + "\n");
}
export function profiles(group: Sample) {
  return samples[group].map(id => {
    const p = profileOf(id);
    assert(p.id === id && p.moves === previous.get(id) && p.ending !== "stops", id);
    assert.equal(p.methods.reduce((s, r) => s + r.moves, 0), p.moves);
    return p;
  });
}
export function heat(runs: Profile[], dest: string) {
  const all = new Map<string, Method & { images: number }>();
  const total = runs.reduce((sum, r) => sum + r.moves, 0);
  const edges = new Map<string, number>();
  const detail: unknown[][] = [];
  for (const { id, methods, edges: links } of runs) {
    for (const [i, j, n] of links) {
      const k = JSON.stringify([methods[i].name, methods[j].name]);
      edges.set(k, (edges.get(k) ?? 0) + n);
    }
    for (const m of methods) {
      if (!all.has(m.name)) all.set(m.name, { name: m.name, method: m.method,
        images: 0, moves: 0, host: 0, calls: 0, entries: 0, loops: [] });
      const a = all.get(m.name)!;
      a.images++;
      a.moves += m.moves;
      a.host += m.host;
      a.calls += m.calls;
      a.entries += m.entries;
      detail.push([id, m.moves, m.entries, m.calls, m.host, m.name]);
      for (const l of m.loops) {
        let old = a.loops.find(x => x.head === l.head && x.latch === l.latch);
        if (!old) a.loops.push(old = { ...l, moves: 0, back: 0 });
        old.moves += l.moves;
        old.back += l.back;
      }
    }
  }
  const ordered = [...all.values()].sort(sorted);
  let cumulative = 0;
  const methods = ordered.filter(m => m.method);
  table(dest + "/methods.tsv", "rank moves pct cumulative_pct images entries calls replies method",
    methods.map((m, i) => [i + 1, m.moves, pct(m.moves, total), pct(cumulative += m.moves, total),
      m.images, m.entries, m.calls, m.host, m.name]));
  table(dest + "/frames.tsv", "program moves entries calls replies owner", detail);
  table(dest + "/loops.tsv", "moves pct returns_to_head first_pc last_pc owner",
    ordered.flatMap(m => m.loops.map(l => [l.moves, pct(l.moves, total), l.back, l.head, l.latch, m.name]))
      .sort((a,b) => Number(b[0]) - Number(a[0])));
  table(dest + "/edges.tsv", "calls caller callee", [...edges].sort((a,b) => b[1] - a[1])
    .map(([k, n]) => [n, ...JSON.parse(k)]));
  let count = 0;
  const half = methods.findIndex(m => (count += m.moves) * 2 >= total) + 1;
  const hot = methods.slice(0, 50), callers = hot.filter(m => m.calls).slice(0, 3);
  assert(hot.length === 50 && callers.length === 3);
  const top = (n: number) => hot.slice(0,n).reduce((sum, m) => sum + m.moves, 0);
  return { hot: hot.map(m => m.name), callers: callers.map(m => m.name), total,
    ten: top(10), fifty: top(50), half, throughHalf: count };
}
export type Ranking = ReturnType<typeof heat>;
export const ranking = (): Ranking => JSON.parse(readFileSync(w + "/ranking.json", "utf8"));
if (import.meta.main) {
  const result = heat(profiles("profile"), w + "/profile");
  writeFileSync(w + "/ranking.json", JSON.stringify(result, null, 2) + "\n");
  const { hot, ...summary } = result;
  console.log(summary);
}

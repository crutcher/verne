// Effects before and after: bun compare.ts BEFORE AFTER [LOSSES]
const load = async (f: string) => new Map((await Bun.file(f).text()).trimEnd().split("\n").map(l => { const i = l.lastIndexOf("\t"); return [l.slice(0, i), Number(l.slice(i + 1))]; }));
const [a, b] = [await load(Bun.argv[2]), await load(Bun.argv[3])];
// ipo_purity_bits as in Compiler/src/effects.jl. One bit: 1 is the promise. More bits: 0 is the promise, 1 is none, the others are under a condition.
const F: [string, number, number][] = [["consistent", 0, 7], ["effect_free", 3, 3], ["nothrow", 5, 1], ["terminates", 6, 1], ["notaskstate", 7, 1], ["inaccessiblememonly", 8, 3], ["noub", 10, 3], ["nonoverlayed", 12, 3], ["nortcall", 14, 1]];
const rank = (v: number, m: number) => m === 1 ? 1 - v : v === 0 ? 0 : v === 1 ? 9 : 1;
let same = 0, common = 0; const loss: Record<string, number> = {}, gain: Record<string, number> = {}; let lost = 0, won = 0; const out: string[] = [];
for (const [k, x] of a) {
  const y = b.get(k); if (y === undefined) continue; common++;
  if (x === y) { same++; continue; }
  const l = F.filter(([, s, m]) => rank(x >> s & m, m) < rank(y >> s & m, m)).map(f => f[0]), g = F.filter(([, s, m]) => rank(y >> s & m, m) < rank(x >> s & m, m)).map(f => f[0]);
  l.forEach(n => loss[n] = (loss[n] ?? 0) + 1); g.forEach(n => gain[n] = (gain[n] ?? 0) + 1);
  if (l.length) { lost++; out.push(k + "\t" + l.join(" ")); } if (g.length) won++;
}
console.log({ before: a.size, after: b.size, common, same, lost, won, loss, gain });
if (Bun.argv[4]) await Bun.write(Bun.argv[4], out.join("\n") + "\n");

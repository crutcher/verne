// Draw by program name. Variant selection follows the stored count.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

export const base = "/opt/verne-yardstick/images/baseline";
const yard = "/opt/verne-yardstick";
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const read = (f: string) => readFileSync(f, "utf8");
export const pool = read(base + "/table.tsv").trimEnd().split("\n")
  .map(l => l.split("\t")).filter(r => r[2] === "right")
  .map(([id, name, , moves]) => {
    const variant = existsSync(yard + "-x86-64/images/" + id + "Image.antt") ? "-x86-64" : "";
    return { id, name, moves: Number(moves), dir: yard + variant, source: yard + "/in/" + id + ".in",
             key: sha("overflow/" + name) };
  }).sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
if (pool.length !== 716 || new Set(pool.map(r => r.key)).size !== pool.length) throw Error("Draw frame changed");
export const lot = pool.slice(0, 60);
export type Case = typeof lot[number];

if (import.meta.main && process.argv.includes("--jobs")) {
  for (const job of batches()) console.log(job.ids.join(" "));
} else if (import.meta.main) {
  console.log(pool.length, "eligible,", lot.length, "drawn,", lot.reduce((n, p) => n + p.moves, 0), "saved moves");
  for (const p of lot) console.log(p.id, p.name, p.moves);
}

// Spread the longest images across small, independent batches.
export function batches() {
  const jobs = Array.from({length: 14}, () => ({ids: [] as string[], moves: 0}));
  for (const p of [...lot].sort((x, y) => y.moves - x.moves)) {
    const job = jobs.filter(j => j.ids.length < 8).sort((a, b) => a.moves - b.moves)[0]!;
    job.ids.push(p.id);
    job.moves += p.moves;
  }
  return jobs;
}

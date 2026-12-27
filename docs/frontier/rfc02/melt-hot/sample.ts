// Only identifiers and prior completion enter the draw. Keep the split
// independent of method names, output, program size and graph success.
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";

export function historical(path: string) {
  const r = Bun.spawnSync(["git", "show", path], { cwd: import.meta.dir });
  assert(r.success, path);
  return r.stdout.toString();
}
const ledger = historical("39d40a7eb446503caaab47c7fc45183c6d369605:desk/out/CORPUS.tsv");
const rows = ledger.trimEnd().split("\n").slice(1).map(r => r.split("\t"))
  .filter(([, , result]) => ["right", "differs"].includes(result));
const rank = (id: string) => createHash("sha256").update("20261227/melt-hot/" + id).digest("hex");
const outside = rows.filter(([id]) => id.startsWith("D")).map(([id]) => id)
  .sort((a, b) => rank(a).localeCompare(rank(b)));
const conformance = rows.filter(([id]) => /^[CU]/.test(id)).map(([id]) => id);
assert.equal(new Set(conformance).size, 217);
assert.equal(new Set(outside).size, 495);
export const samples = {
  profile: [...conformance, ...outside.slice(0, 30)],
  test: outside.slice(30, 60),
};
export type Sample = keyof typeof samples;
export const previous = new Map(rows.map(([id, , , moves]) => [id, +moves]));
if (import.meta.main) {
  for (const group of ["profile", "test"] as const) {
    for (const id of samples[group]) console.log(group + "\t" + id);
  }
}

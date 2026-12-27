// Conformance files have moved since the count. Use their original paths.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { historical, samples, type Sample } from "./sample";
const w = process.env.EVAL_WORK!;
const raw = JSON.parse(readFileSync(w + "/raw/names.json", "utf8"));
const table = new Map(readFileSync(import.meta.dir + "/../yardstick/table-repaired.tsv", "utf8")
  .trimEnd().split("\n").map(r => r.split("\t").slice(0, 2) as [string, string]));
const group = process.argv[2] as Sample;
mkdirSync(w + "/" + group + "/in", { recursive: true });
for (const id of samples[group]) {
  const name = table.get(id)!;
  if (id.startsWith("D")) assert.equal(raw[id], name);
  const source = id.startsWith("D") ? readFileSync(w + "/raw/in/" + id + ".in")
    : historical("5d2c9b0ed0da307258e55f6b51c6e1c53f2a2ee0:tests/conformance/" + name + ".jl");
  assert(source.length);
  writeFileSync(w + "/" + group + "/in/" + id + ".in", source);
}

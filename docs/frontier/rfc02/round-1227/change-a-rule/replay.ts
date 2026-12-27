// Replay the six enriched images. Preserve each saved host and judge,
// and compare old answers with the original baseline. Keep these results
// separate from the draw, even if their common prefixes match.
import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { ids } from "./cover";
import { compute, validate, type Runs } from "./run";
import { lot, read } from "./lot";

const [dir, raw, ...only] = process.argv.slice(2);
assert(dir && raw, "Give the directory from cover.ts and the original run directory");
const image = dir + "/images/CoveredImage.antt";
const calls = read(image).split("\ncalls = [")[1].split("\n]")[0];
const items = ids.map((id, i) => {
  assert(calls.trim().split("\n")[i].trim().startsWith("(struct typeof⟨t00" + (i + 1) + "⟩ empty,"));
  const c = lot.find(c => c.id === id)!;
  const runner = "/images/Run" + id + ".antt";
  const s = read(c.dir + runner);
  assert(s.includes("answer = report right (nth calls 0)"));
  writeFileSync(dir + runner, s.replace("answer = report right (nth calls 0)", "answer = report right (nth calls " + i + ")"));
  copyFileSync(image, dir + "/images/" + id + "Image.antt");
  return {...c, dir};
});
// Run in small batches. With --compare, check the finished batches only.
if (only[0] !== "--compare") {
  assert(only.every(id => ids.includes(id)));
  for (const c of items) if (!only.length || only.includes(c.id)) compute(dir, [c]);
  if (!items.every(c => existsSync(dir + "/" + c.id + ".json"))) process.exit(0);
}
const lines = [["id","policy","first","moves","ending","stdout","stderr"]];
for (const c of items) {
  const baseline: Runs = JSON.parse(read(raw + "/" + c.id + ".json"));
  const augmented: Runs = JSON.parse(read(dir + "/" + c.id + ".json"));
  validate(c, baseline);
  validate(c, augmented);
  for (const key of ["lowRun", "opRun"] as const) {
    const s = augmented[key], t = baseline[key];
    const witness = (r: typeof s) => {
      const e = r.events[0];
      if (!e) return null;
      return [e.move,e.type,e.x,e.op,e.y,e.wrapped,e.stack[0].name,e.stack[0].line,e.stack[0].pc,e.old,e.raised];
    };
    assert.deepEqual(witness(s), witness(t));
    assert(s.out.startsWith(t.out) && s.err.startsWith(t.err));
    const string = (hex: string) => JSON.stringify(Buffer.from(hex, "hex").toString());
    const line = [c.id, key === "lowRun" ? "primitive" : "operator", String(s.events[0]?.move ?? "-"),
      String(s.moves), s.end.match(/^some \((\w+)/)?.[1] ?? "limit", string(s.out), string(s.err)];
    console.log(line.join(" "));
    lines.push(line);
  }
}
writeFileSync(dir + "/covered.tsv", lines.map(l => l.join("\t")).join("\n") + "\n");

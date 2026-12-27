// Bind IDs to their original bytes. The old tables supply membership only.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { draw, file, manifest, names, original, sha } from "./draw";
export const work = process.env.EVAL_WORK!;
assert(work?.startsWith("/"));
export function corpus() {
  const drawn = draw();
  assert.equal(manifest(drawn), file("docs/frontier/rfc02/round-1227/count-on-rc2/draw.tsv"));
  const missing = new Set(file("docs/frontier/rfc02/round-1227/count-on-rc2/given/images.tsv").split("\n").map(l => l.split("\t"))
    .filter(r => r[6] === "exported, NOT JUDGED").map(r => r[1]));
  const baseline = file((process.env.PRIOR ?? "/opt/verne-yardstick/images") + "/baseline/table.tsv");
  const old = baseline.trimEnd().split("\n").map(l => l.split("\t")).filter(r => r[2] !== "skipped")
    .map(([id,name]) => {
      assert.equal(names[id], name);
      return {id,name,body:original(id),pending:missing.has(id),fresh:false};
    });
  assert.equal(old.length,1163);
  assert.equal(old.filter(p => p.pending).length,100);
  const programs = [...old,...drawn.map(({id,name,body}) => ({id,name,body:Buffer.from(body),pending:false,fresh:true}))];
  assert.equal(new Set(programs.map(p => p.id)).size,1363);
  return programs;
}
if (import.meta.main) {
  mkdirSync(work + "/in");
  const rows = corpus().map(({id,name,body,fresh,pending}) => {
    writeFileSync(work + "/in/" + id + ".in", body);
    return {id,name,fresh,pending,sha256:sha(body)};
  });
  writeFileSync(work + "/inputs.json", JSON.stringify(rows));
}

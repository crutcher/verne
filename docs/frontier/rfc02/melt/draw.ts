// A stratified sample without replacement. Each exported definition
// gets one rank. Use a Char witness only in the designated stratum.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import type { Row } from "./pool";

const seed = "20261227/melt-return";
const hash = (s: string) => createHash("sha256").update(seed + "/" + s).digest("hex");

function draw(data: Row[]) {
  const key = (r: Row) => hash(r.header);
  data.sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
  const used = new Set<string>();
  console.log("#", seed, new Set(data.map(x => x.header)).size, "distinct methods");
  console.log("# rank\tstratum\timage\tobject\targuments\tmethod");
  function take(n: number, pool: string) {
    for (const r of data) {
      if (used.has(r.header)) continue;
      if (pool !== "all" && !r.features.includes(pool) && !r.ts.includes(pool as Row["ts"][number])) continue;
      used.add(r.header);
      console.log([used.size, pool, r.suite, r.object, r.ts.join(","), r.header].join("\t"));
      if (!--n) return;
    }
    console.error("Unused", pool, "slots go to the full population", n);
  }
  take(3, "write");
  take(3, "read");
  take(4, "loop");
  take(2, "throw");
  take(3, "new");
  take(1, "Char");
  take(1, "Bool");
  take(1, "UInt64");
  take(2, "call");
  take(30 - used.size, "all");
  assert.equal(used.size, 30);
}

export function lot() {
  return readFileSync(import.meta.dir + "/lot.tsv", "utf8").trim().split("\n")
    .filter(l => !l.startsWith("#")).map(line => {
      const [rank, stratum, suite, object, types, header] = line.split("\t");
      return { rank: +rank, stratum, suite, object: +object, ts: types.split(",") as Row["ts"], header };
    });
}
if (import.meta.main) draw(readFileSync(process.argv[2], "utf8").trim().split("\n").map(s => JSON.parse(s)));

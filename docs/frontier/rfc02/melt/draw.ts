// A stratified sample without replacement. Each exported definition
// gets one rank. Use a Char witness only in the designated stratum.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import type { Row } from "./pool";

function draw(data: Row[], original: boolean, blind: boolean) {
  const seed = original ? "20261227/melt-return" : blind ? "20261227/melt-proved" : "20261227/melt-wider";
  const hash = (s: string) => createHash("sha256").update(seed + "/" + s).digest("hex");
  const population = new Set(data.map(x => x.header));
  assert.equal(population.size, 283);
  if (!original) {
    // pool.ts already removes the ten controls. A ticket can have a
    // second argument witness, so exclude by source header, not row.
    const prior = new Set([...lot(), ...(blind ? lot(true) : [])].map(x => x.header));
    assert.equal(prior.size, blind ? 60 : 30);
    for (const h of prior) assert(population.has(h));
    data = data.filter(x => !prior.has(x.header));
    assert.equal(new Set(data.map(x => x.header)).size, blind ? 223 : 253);
  }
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

type Ticket = Pick<Row, "suite" | "object" | "header" | "ts"> & { rank: number; stratum: string };
export function lot(fresh: boolean | "blind" = false): Ticket[] {
  const file = fresh === "blind" ? "/blind.tsv" : fresh ? "/fresh.tsv" : "/lot.tsv";
  const rows = readFileSync(import.meta.dir + file, "utf8").trim().split("\n")
    .filter(l => !l.startsWith("#")).map(line => {
      const [rank, stratum, suite, object, types, header] = line.split("\t");
      return { rank: +rank, stratum, suite, object: +object, ts: types.split(",") as Row["ts"], header };
    });
  assert.equal(rows.length, 30);
  const used = new Set(fresh ? [...lot(), ...(fresh === "blind" ? lot(true) : [])].map(x => x.header) : []);
  for (const [i, row] of rows.entries()) {
    assert.equal(row.rank, i + 1);
    assert(!used.has(row.header));
    used.add(row.header);
  }
  return rows;
}
if (import.meta.main) draw(readFileSync(process.argv[2], "utf8").trim().split("\n")
  .map(s => JSON.parse(s)), process.argv[3] === "original", process.argv[3] === "blind");

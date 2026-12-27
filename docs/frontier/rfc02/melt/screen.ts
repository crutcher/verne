// The draw can see only the definition's execution. Never import a
// compiler here. Try the argument layouts in exporter order.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { loadCode, nil, zero } from "./values";
import { instantiate } from "./entry";
import { lot } from "./draw";
import { images } from "./images";
import { features, excluded } from "./pool";
import { term } from "./prepare";
import { follow, touched } from "./trips";
import { enter, readSuite, names, sample, type Pick } from "./vectors";

export type Witness = Pick & { trial: number; from: number; to: number; trips: number; reads: number; writes: number };
const seen = new Set([...lot(), ...lot(true)].map(p => p.header));
// The other ten controls are Main methods and two scalar operators.
// Check that an earlier header cannot reappear in a different image.
assert.equal(seen.size,60);

function probe(suite: string, id: number, longer: boolean): Witness | undefined {
  const { root } = loadCode(term + "/step");
  const bank = new Map();
  for (const p of readSuite(suite)) {
    if (p.object !== id) continue;
    const { object, header, roles } = p;
    const m = enter(root, p, bank);
    if (!m) { console.error("no dispatch", header); continue; }
    for (let trial = 0; trial < 2; trial++) {
      const { args, heap } = sample(p, trial);
      const state = instantiate(m.state,args,heap,nil,zero);
      const r = follow(root, state, bank, longer ? 6000 : 2000, longer);
      const loop = r.loops.find(l => l.depth === 1 && touched(l));
      console.error(suite, object, p.name, roles.join(","), trial, r.moves, r.end, loop?.trips.length ?? "-");
      if (loop) return { suite, object, header, roles, trial, from: loop.from, to: loop.to,
        trips: loop.trips.length, reads: loop.trips.reduce((s,t) => s+t.reads,0),
        writes: loop.trips.reduce((s,t) => s+t.writes,0) };
    }
  }
}

function screen(suites: string[], prior?: string) {
  if (prior) for (const r of tickets(prior)) seen.add(r.header);
  for (const suite of suites) {
    const rows = readSuite(suite);
    for (const [object, header] of new Map(rows.map(p => [p.object,p.header]))) {
      if (seen.has(header)) continue;
      assert(!/^(?:>|\*)\(/.test(header) && !header.includes(" @ Main "));
      const r = Bun.spawnSync(["timeout","-k","2s","598s","bun",import.meta.path,"probe",suite,String(object), prior ? "longer" : "short"],
        {stderr:"inherit"});
      assert(r.success, header);
      if (r.stdout.length) {
        const w = JSON.parse(r.stdout.toString());
        assert.equal(w.header,header);
        assert(w.trips >= 3 && w.reads+w.writes > 0);
        seen.add(header);
        console.log(JSON.stringify(w));
      }
    }
  }
}

export function tickets(path: string): Witness[] {
  const rows: Witness[] = readFileSync(path,"utf8").trim().split("\n").map(l => JSON.parse(l));
  assert.equal(new Set(rows.map(r => r.header)).size, rows.length);
  for (const r of rows) assert(!seen.has(r.header) && r.trips >= 3 && r.reads+r.writes > 0);
  return rows;
}
function draw(pool: string, previous?: string) {
  const seed = previous ? "20261227/vector-trips/2" : "20261227/vector-trips/1";
  const hash = (r: Witness) => createHash("sha256").update(seed + "/" + r.header).digest("hex");
  const old = new Set(previous ? tickets(previous).map(r => r.header) : []);
  const rows = tickets(pool).filter(r => !old.has(r.header));
  assert(rows.length >= 20);
  console.error(seed, rows.length, "remaining");
  rows.sort((x,y) => hash(x) < hash(y) ? -1 : hash(x) > hash(y) ? 1 : 0);
  for (const r of rows.slice(0,20)) console.log(JSON.stringify(r));
}

if (import.meta.main) {
  const [mode, arg, id] = process.argv.slice(2);
  if (mode === "probe") {
    const w = probe(arg,+id,process.argv[5] === "longer");
    if (w) console.log(JSON.stringify(w));
  } else if (mode === "upper") upper();
  else if (mode === "draw") draw(arg,id);
  else if (mode === "extend") screen(id ? process.argv.slice(4) : names, arg);
  else screen(mode ? process.argv.slice(2) : names);
}

// A static upper bound only. No method enters the sample this way.
function upper() {
  const all = new Set<string>();
  for (const file of Object.values(images)) {
    for (const block of readFileSync(file,"utf8").split("\n\n")) {
      if (!block.includes("body = some") || !features(block,[]).includes("loop")) continue;
      all.add(block.match(/^-- (.+)\nabbrev \S+ : S.Method$/m)![1]);
    }
  }
  const old = [...all].filter(h => seen.has(h) || excluded.test(h));
  console.log(Object.keys(images).length, "images,", all.size, "back edges by header,", old.length,
    "old,", all.size-old.length, "left");
}

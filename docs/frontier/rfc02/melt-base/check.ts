// Generate one program. Compare each returned state from the executable
// with Core from the boot call through dispatch, handoff and termination.
import { strict as assert } from "node:assert";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { type V, equal, Kind, field } from "../melt/values";
import { stack, input } from "../melt/check";
import { run, stats } from "../melt/counter";
import { trace } from "../melt/measure";
import { start, execute } from "../melt/specialise";
import { ended } from "../melt/baseline";
import { width, sign } from "../melt-sink/words";
import { drive } from "../melt-sink/run";
import { emit } from "./emit";

const dir = process.env.EVAL_WORK!;
const binary = dir + "/calls";
const { root, arena, cases } = emit();
const executeFile = (cmd: string[]) => {
  const p = Bun.spawnSync(cmd, { stderr: "inherit", maxBuffer: 32 << 20 });
  assert(p.success, cmd.join(" "));
  return p.stdout.toString().trim();
};
executeFile(["bash", import.meta.dir + "/../melt-sink/build.sh", "calls"]);
mkdirSync(dir + "/asm", { recursive: true });
for (const f of ["enter", "batch", "find", ...cases.map(c => "method" + c.m.index)]) {
  const asm = executeFile(["objdump", "-d", "--disassemble=main::" + f, binary]);
  assert(asm.includes("<main::" + f + ">"));
  writeFileSync(dir + "/asm/" + f, asm + "\n");
}

// Validate the shared tree file independently of the arena's node numbers.
const rows = readFileSync(dir + "/constants.txt", "utf8").trim().split("\n");
assert.equal(rows.length, arena.constants.length);
for (const [i, row] of rows.entries()) {
  const [a, b] = row.split(" "), x = arena.constants[i];
  if (a === "0") assert(x.k === Kind.Num && x.n === BigInt(b));
  else {
    const l = Number(a) - 1 - (1 << 30), r = Number(b) - (1 << 30);
    assert(x.k === Kind.Pair && l >= 0 && r >= 0 && l < i && r < i);
    assert(x.a === arena.constants[l] && x.b === arena.constants[r]);
  }
}

function word(s: V) {
  const end = field(s, 9).b;
  assert.equal(end.a.n, 0n);
  const v = end.b.a;
  return field(v.a.n === 11n ? field(v, 2).b.a : v, 2).n;
}

function check({ m, w, p, graph }: typeof cases[number]) {
  const book = dir + "/book-" + m.index;
  const bank = new Map();
  const loop = m.index === 40 || m.index === 0;
  const cases = w.vector ? Array.from({ length: 16 }, (_, i) => BigInt(i)) :
    loop ? [width - 1n, ...Array.from({ length: 17 }, (_, i) => BigInt(i))] :
    [0n, 1n, 2n, 5n, 255n, 256n, 262144n, 999999n, sign - 1n, sign, sign + 1n, width - 1n];
  assert.equal(executeFile([binary, "guards", book, "6"]), "ok");
  let checks = 0, core = 0, calls = 0;
  const trips: number[][] = [];
  const sizes = new Set<string>();
  for (const [j, x] of cases.entries()) {
    const y = cases[cases.length - 1 - j];
    const ref = [w.before(x, y)];
    const entry = w.entry(x, y);
    const cursor = start(p, entry);
    assert(!cursor.declined);
    const old = stats();
    while (!ended(ref.at(-1)!)) {
      const state = ref.at(-1)!;
      if (m.index === 40 && trace(stack(state)).at(-1) === "top_set_bit@1") calls++;
      const next = run(root, input(state), undefined, undefined, bank)!;
      assert(next && ref.length < 5000);
      assert(equal(next, ref.length === 1 ? entry : execute(cursor, old)!));
      ref.push(next);
    }
    const last = ref.length - 1;
    assert(!old.code && !old.defs);
    core += last;
    const answer = m.index === 41 ? w.references[j] : word(ref[last]);
    if (m.index === 41)
      assert(equal(field(ref[last], 9).b.b.a, field(field(field(ref[0], 6).b.a.b, 1), 2).b.a));
    const r = drive(p, graph, entry, last, (_, e, cost) => {
      if (loop && x === 16n) trips.push([e.costs.length, e.costs.reduce((a, b) => a + b, 0), cost]);
    });
    assert(!r.exact && r.moves === last - 1 && equal(ref[last], r.state));
    // Stops include the calling state, every move, delivery and stasis.
    for (const stage of [5, 6, 7, 8, 10]) {
      const count = Math.max(last + 2, 51);
      const key = w.vector ? 100000n + 2n * x : x;
      const lines = executeFile([binary, "dump", book, String(stage), String(key), String(y), String(count)]).split("\n");
      assert.equal(lines.length, count);
      for (const [budget, line] of lines.entries()) {
        const [n, id, result, ...data] = line.split(" ").map(BigInt);
        const k = Math.min(budget, last), layout = arena.shapes[Number(id) - 1];
        assert.equal(n, BigInt(k));
        assert.equal(result, budget >= last ? answer : 0n);
        const full = stage <= 6 && k >= last - 1 || stage === 10 && k === last;
        assert.equal(data.length, 2 * (layout.leaves.length + (full ? layout.pairs.length : 0)));
        const actual = arena.decode(Number(id), data);
        assert(equal(actual, ref[k]), m.name + " " + x + " budget " + budget + " stage " + stage);
        if (full && budget === k)
          sizes.add([k === last ? "delivered" : "handoff", layout.pairs.length, layout.leaves.length].join("/"));
        checks++;
      }
    }
  }
  if (m.index === 40) assert.equal(calls, 136);
  return { index: m.index, name: m.index ? m.name : "sum16", key: w.key, object: w.object, rows: w.entries,
    checks, core, calls, trips, sizes: [...sizes] };
}
const results = [];
for (const c of cases) {
  const r = check(c);
  console.log(r.name, r.rows, r.core, r.checks, r.sizes.join(" "));
  results.push(r);
}
writeFileSync(dir + "/native.json", JSON.stringify(results) + "\n");

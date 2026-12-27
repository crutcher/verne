// Read the two passes independently. Recount the emitted code and check
// that the inputs, interpreter costs and observed stops stayed paired.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import type { Row } from "./table";
import { lot } from "./draw";

type Trial = Row & { seconds: number };
const load = (path: string): Trial[] => readFileSync(path, "utf8").trim().split("\n").map(x => JSON.parse(x));
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
function check(rows: Trial[], vectors: boolean) {
  const picks = lot();
  const total = { controls: 0, draw: 0, prefixMoves: 0, instructions: 0, pairs: 0,
    beforeEnd: 0, stateChecks: 0, traces: 0, guardLookups: 0, workerSeconds: 0 };
  for (const r of rows) {
    total.workerSeconds += r.seconds;
    if (!r.kinds) { assert(r.first); continue; }
    const old = r.index < 10;
    assert.equal(sum(Object.values(r.kinds)), r.instructions);
    assert.equal(r.empty.moves, r.suspended.moves);
    const args = old ? [] : picks[r.index - 10].ts;
    const lookups = vectors ? args.filter(t => t === "Vector").length : 0;
    for (const t of [r.empty, r.suspended]) {
      assert(t.checked >= 51 * r.count);
      assert.equal(t.lookups ?? 0, lookups * r.count);
      total.guardLookups += t.lookups ?? 0;
      total.stateChecks += t.checked;
      if (!r.first) {
        assert.equal(t.handoffs, r.count);
        assert.equal(t.fallback, 0);
        assert.equal(t.prefix.code + t.prefix.defs + t.guard.code + t.guard.defs, 0);
      }
    }
    if (old) {
      assert(r.comparison && !r.comparison.kinds.resume);
      total.stateChecks += r.empty.checked;
    } else {
      assert.equal(r.ending.throw ?? 0, r.traces);
      total.traces += r.traces;
      total.beforeEnd += r.count - sum(Object.values(r.ending));
    }
    if (!r.first) {
      assert(r.kinds.handoff && !r.kinds.resume && !r.reasons.length);
      for (const k of Object.keys(r.kinds))
        assert(["pair", "prim", "case", "next", "copy", "handoff", "native3", "native20"].includes(k), k);
      total.prefixMoves += r.suspended.moves;
      total.instructions += r.instructions;
      total.pairs += r.kinds.pair ?? 0;
      if (old) total.controls++; else total.draw++;
    }
  }
  console.error(vectors ? "After" : "Before", JSON.stringify(total));
}

function cause(r: Trial) {
  const why = r.first;
  if (!why) return "yes";
  if (why.startsWith("attempt 0")) return why.includes("diff_names") ? "tuple" : "header";
  if (why.startsWith("attempt 15")) return "storage";
  if (why.startsWith("fork limit")) return "forks";
  if (why.startsWith("block limit")) return "blocks";
  return why;
}

export function compare(a: string, b: string) {
  const before = load(a), after = load(b);
  assert.equal(before.length, after.length);
  assert.equal(before.length, new Set(before.map(r => r.index)).size);
  check(before, false);
  check(after, true);
  console.log("| # | method | before | after | blocks | instructions | ms | seconds |");
  console.log("|---:|---|---|---|---:|---:|---:|---:|");
  for (const [i, x] of before.entries()) {
    const y = after[i];
    assert.equal(x.index, y.index);
    assert.equal(x.name, y.name);
    if (x.kinds && y.kinds) {
      assert.equal(x.count, y.count);
      assert.deepEqual(x.ending, y.ending);
      for (const k of ["empty", "suspended"] as const) {
        assert.equal(x[k].moves, y[k].moves);
        assert.equal(x[k].checked, y[k].checked);
        assert.deepEqual(x[k].raw, y[k].raw);
        assert.deepEqual(x[k].last, y[k].last);
      }
      if (!y.empty.lookups) {
        assert.equal(x.blocks, y.blocks);
        assert.deepEqual(x.kinds, y.kinds);
        assert.equal(x.first, y.first);
      }
    }
    const both = (k: "blocks" | "instructions" | "ms" | "seconds") =>
      [x, y].map(r => k === "seconds" ? r.seconds.toFixed(2) : r[k] ?? "–").join("/");
    console.log("| " + [x.index < 10 ? "old" : x.index - 9, "`" + x.name + "`", cause(x), cause(y),
      both("blocks"), both("instructions"), both("ms"), both("seconds")].join(" | ") + " |");
  }
  if (!before.some(r => r.index < 10)) return;
  console.log("\n| method | nodes | moves | raw | C/D/E | nested | empty | top | top size/ms | delivery | checks |");
  console.log("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const r of before.filter(x => x.index < 10 && x.kinds)) {
    const t = r.suspended, raw = t.raw, top = r.comparison!;
    const per = (n: number) => (n / t.moves).toFixed(2);
    const reads = [per(raw.code), per(raw.defs), Math.round(raw.env / t.moves)].join("/");
    const cost = (v: typeof t) => per(v.prefix.ops + v.guard.ops);
    const topCost = (top.ops / (t.moves + r.count)).toFixed(2);
    console.log("| " + ["`" + r.name + "`", r.nodes, t.moves, Math.round(raw.ops / t.moves),
      reads, cost(t), cost(r.empty), topCost, top.instructions + "/" + top.ms,
      Math.round(t.last.ops / r.count), 2 * r.empty.checked + t.checked].join(" | ") + " |");
  }
}
if (import.meta.main) compare(process.argv[2], process.argv[3]);

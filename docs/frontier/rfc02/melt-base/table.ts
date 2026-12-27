// Write tab-separated tables under scratch. The checked-in copies are a
// snapshot. All ratios use unrounded medians or instruction totals.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { indices } from "./cases";
import { lot } from "../melt/draw";

const dir = process.env.EVAL_WORK!;
const read = (file: string) => readFileSync(dir + "/" + file, "utf8").trim();
const write = (file: string, rows: (number | string)[][]) =>
  writeFileSync(dir + "/" + file, rows.map(r => r.join("\t")).join("\n") + "\n");

// Specific costs beyond the common budget, transfer and state rebuilding
// columns. Where the image throws we give its outcome instead of inferring
// any work that a native Julia exception would save.
const extra: Record<string, string> = {
  s: "loop budget and saved prior sum",
  gcds: "path budgets and transfers at joins",
  pairs: "two loop budgets and prior counters",
  ">": "branch to a Bool state",
  "*": "trees for both arguments and the product",
  per_round: "deferred heap writes and replay",
  f: "two exits for the signed test",
  two_boxes: "three journal entries per call",
  raise_word: "pre-unwind frame for Core",
  g: "saved operands of subtraction",
  "collect_to!": "MethodError at iterate in LotMinus",
  axes1: "checked vector header and range cells",
  __throw_gcd_overflow: "object journal and pre-unwind state",
  _throw_argerror: "MethodError in the image",
  unchecked_oneto: "range construction frame",
  Box: "maker update and journal replay",
  trunc: "MethodError in the image",
  _any_tuple: "MethodError in the image",
  "<": "branch to a Bool state",
  firstindex: "vector guard even for constant 1",
  eachindex: "checked vector header and range cells",
  midpoint: "saved difference and shift",
  UInt64: "check and separate throw path",
  top_set_bit: "two states for the zero test",
  length: "checked header and saved field reads",
  "+%": "saved addition frame",
  bswap: "byte operations before native optimisation",
  "-": "saved negation frame",
};
const header = ["case", "method", "inputs", "throws", "moves", "before/move", "fast/move", "after/move",
  "rebuild/call", "writes", "checks", "extra work, outcome or first refusal"];
const methods: (string | number)[][] = [header];
const counts = indices.map(i => JSON.parse(read("count-" + i + ".json")));
let checked = 0, refused = 0;
for (const r of counts) {
  const per = (n: number) => r.refusal ? "-" : (n / r.moves).toFixed(3);
  const note = r.refusal ? r.refusal + (r.index === 23 ? " at steprange_last → rem, statement 2" : "") : extra[r.name];
  assert(note && r.moves && r.calls);
  if (r.refusal) refused += r.checks;
  else checked += r.checks;
  const rank = r.index < 10 ? "C" + (r.index + 1) : "D" + lot()[r.index - 10].rank;
  methods.push([rank, r.name, r.calls, r.throws, r.moves, (r.before / r.moves).toFixed(3),
    per(r.fast), per(r.after), r.refusal ? "-" : (r.rebuild / r.calls).toFixed(2),
    r.refusal ? "-" : r.writes, r.checks, note]);
}
write("methods.tsv", methods);
console.log("State checks with both passes", checked, "with only the original", refused);

type Row = { index: number; stage: string; round: number; count: number; elapsed: number;
  start: number; finish: number; sum: string };
const raw: Row[] = read("batches.jsonl").split("\n").map(r => JSON.parse(r));
const native = JSON.parse(read("native.json"));
const stages = ["floor", "find", "guard", "word", "save", "full", "cached", "last", "shaped", "compact", "answer", "O1", "O2"];
const shown = ["full", "cached", "last", "compact", "answer"];
const table: (string | number)[][] = [["method", "bodies", "state checks", ...stages, ...shown.map(s => s + "/O2"),
  "load range", "checksum"]];
const rounds = Number(process.env.ROUNDS ?? 15);
assert(rounds > 0 && rounds % 2 === 1 && raw.length === rounds * native.length * stages.length);
let n = 0, states = 0;
const hits = shown.map(() => 0);
for (const m of native) {
  const rows = raw.filter(r => r.index === m.index);
  const med = stages.map(stage => {
    const trial = rows.filter(r => r.stage === stage);
    assert.equal(trial.length, rounds);
    assert(trial.every((r, i) => r.round === i && r.count === 1_000_000));
    return trial.map(r => r.elapsed / r.count).sort((a, b) => a - b)[rounds >> 1];
  });
  const sums = new Set(rows.filter(r => stages.indexOf(r.stage) >= 3).map(r => r.sum));
  assert.equal(sums.size, 1);
  const loads = rows.flatMap(r => [r.start, r.finish]);
  const at = (stage: string) => med[stages.indexOf(stage)];
  const ratios = shown.map(s => at(s) / at("O2"));
  if (m.index && m.index !== 40) {
    n++;
    ratios.forEach((x, i) => { if (x <= 2) hits[i]++; });
  }
  states += m.checks;
  table.push([m.name, m.rows, m.checks, ...[...med, ...ratios].map(x => x.toFixed(2)),
    Math.min(...loads).toFixed(2) + "-" + Math.max(...loads).toFixed(2), ...sums]);
}
write("timings.tsv", table);
console.log("Decoded states", states, "within 2x of Julia O2 on", n, "Base methods", hits);
console.log(read("timings.tsv"));

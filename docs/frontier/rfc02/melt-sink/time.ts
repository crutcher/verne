// Alternate the order inside each pair. Use an in-process clock for each
// engine, leaving table input, command startup and printing outside it.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { Kind, field, num, nil, equal } from "../melt/values";
import { fill, ended } from "../melt/baseline";
import { run, type Bank } from "../melt/counter";
import { input } from "../melt/check";
import { width, sign } from "./words";
import { emit, decode, base } from "./print";

const dir = process.env.EVAL_WORK!;
const { constants, m, root } = emit();
// Validate every row against its shared node before using the pool.
const rows = readFileSync(dir + "/constants.txt", "utf8").trim().split("\n");
assert.equal(rows.length, constants.length);
for (const [i, row] of rows.entries()) {
  const [a, b] = row.split(" "), v = constants[i];
  if (a === "0") assert(v.k === Kind.Num && v.n === BigInt(b));
  else {
    const l = Number(a) - 1 - base, r = Number(b) - base;
    assert(v.k === Kind.Pair && l >= 0 && l < i && r >= 0 && r < i);
    assert(v.a === constants[l] && v.b === constants[r]);
  }
}
const invoke = (cmd: string[], stdin?: string) => {
  const p = Bun.spawnSync(cmd, { cwd: import.meta.dir, stdin: stdin ? Bun.file(stdin) : "ignore",
    stderr: "inherit", maxBuffer: 8 << 20 });
  if (!p.success) throw Error(cmd.join(" ") + " failed");
  return p.stdout.toString().trim();
};
for (const name of ["one", "calls"]) invoke(["bash", "build.sh", name]);

// Check every concrete node, including the shared subtrees. For large
// words check prefixes only. The high bits exercise signed tests and wrap.
let checked = 0;
const bank: Bank = new Map();
for (const n of [0n, 1n, 2n, 3n, 16n, sign - 1n, sign, width - 1n]) {
  const count = n === 16n ? 401 : 101;
  const rows = invoke([dir + "/calls", "dump", String(n), String(count)]).split("\n");
  assert.equal(rows.length, count);
  let state = fill(m.state, [num(n)], m.state.a, nil);
  for (const [k, row] of rows.entries()) {
    assert(equal(decode(row, constants), state), "Rattle stop " + k + " for " + n);
    if (!ended(state)) state = run(root, input(state), undefined, undefined, bank)!;
    checked++;
  }
}
console.log("Checked", checked, "Rattle stops.");
if (process.argv.includes("--check")) process.exit(0);

type Engine = "one" | "plain" | "fast" | "julia";
const load = () => readFileSync("/proc/loadavg", "utf8").trim().split(" ").slice(0, 3).map(Number);
function measure(engine: Engine, n: number) {
  const count = engine === "one" ? 1 : n !== 16 ? 64 : engine === "fast" ? 150000 : 3000000;
  const args = [String(n), String(count)];
  const start = load();
  const text = engine === "one" ? invoke([dir + "/one"], dir + "/wire") :
    engine === "julia" ? invoke([process.env.JULIA ?? "julia", "-O1", "--startup-file=no", "--threads=1", "bench.jl", ...args]) :
    invoke([dir + "/calls", engine, ...args]);
  const words = text.split(/\s+/);
  if (engine === "one") assert.equal(Number(words.shift()), 398);
  const ns = Number(words.shift());
  assert(ns > 0);
  let bits: bigint;
  if (engine === "fast") {
    const state = decode(words.join(" "), constants);
    assert(ended(state));
    bits = field(field(state, 9).b.b.a, 2).n;
  } else bits = BigInt(words[0]);
  assert.equal(bits, BigInt(n * (n + 1) / 2));
  return { engine, count, ns, start, end: load(), per: ns / count };
}

type Sample = ReturnType<typeof measure>;
const records: { n: number; round: number; first: Sample; second: Sample }[] = [];
function median(xs: number[]) { return xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]; }
const julia = process.env.JULIA ?? "julia";
const version = invoke([julia, "-O1", "--startup-file=no", "--threads=1", "--version"]);
const cpus = invoke(["nproc", "--all"]);
console.log(version, cpus, "logical CPUs");
measure("one", 16);
for (const n of [16, 1000000]) {
  for (const other of ["julia", "plain", "one"] as const) {
    if (other === "one" && n !== 16) continue;
    const fast: number[] = [], baseline: number[] = [], loads: number[] = [];
    for (let round = 0; round < 15; round++) {
      const first = measure(round % 2 ? other : "fast", n);
      const second = measure(round % 2 ? "fast" : other, n);
      records.push({ n, round, first, second });
      fast.push((round % 2 ? second : first).per);
      baseline.push((round % 2 ? first : second).per);
      loads.push(first.start[0], first.end[0], second.start[0], second.end[0]);
    }
    const ratios = fast.map((x, i) => x / baseline[i]);
    console.log(n, other, "median ns", median(fast), median(baseline), "fast/other", median(ratios),
      "quartiles", ratios[3], ratios[11], "load", Math.min(...loads), Math.max(...loads));
    writeFileSync(dir + "/timing.json", JSON.stringify({ version, cpus, records }) + "\n");
  }
}

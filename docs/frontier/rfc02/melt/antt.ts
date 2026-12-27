// Compare the residual programs with the definition itself, run by AnTT.
// counter.ts can't tell on its arithmetic, its shortcuts or its reader of
// terms: the specialiser uses the same ones. AnTT uses none of them.
// bun antt.ts PATH, with the state file of prepare.ts. MOVES says how far.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { specialise, parameter, start, execute } from "./specialise";
import { loadCode, loadData, zero, nil, pair, equal } from "./values";
import { entries } from "./check";
import { methods, term } from "./prepare";
import { startPath, fill, ended } from "./baseline";
import { stats } from "./counter";

const moves = Number(process.env.MOVES ?? "130"), wide = 0xfedcba9876543211n;
const inputs: Record<string, bigint[][]> = {
  s: [[3n], [(1n << 63n) + 5n]], gcds: [[12n, 18n], [35n << 50n, 21n << 50n]], pairs: [[3n]], per_round: [[2n]],
  ">": [[1n << 63n, 7n], [9n, 9n]], "*": [[wide, 0x9e3779b97f4a7c15n], [0n, 5n]], sref: [[3n]], sfield: [[3n]], twice: [[2n]],
};
const list = methods.flatMap(m => (inputs[m.name] ?? [[12n, 18n], [wide, 7n]]).map(args => ({ ...m, args: args.slice(0, m.argc) })));
const path = startPath()!, dir = dirname(dirname(path));
const suites = Array.from(new Set(methods.map(m => m.suite)));
writeFileSync(dir + "/src/Traces.antt", `from Prim.Native.Nat use ℕ, zero, suc
from std.List use [], ◌∷◌
from machine.Core use V, pair, num
from julia.State use State, struct, named, bits, empty, quiet
from julia.Step use move
from julia.Choice use ours
from julia.Run use booted
use julia.Known as K
from own.Encode use encodeState
${suites.map(s => "use own." + s + "Image").join("\n")}

abbrev trace : ℕ → State → V
trace zero s = num 0
trace (suc n) s = pair (encodeState s) (trace n (move ours 0 quiet s))

abbrev pub traces : V
traces = ${list.reduceRight((t, { suite, id, args }) => `(pair (trace ${moves + 1} (move ours 0 quiet (booted ${suite}Image.image
  (struct (named ${id} empty) empty) [ ${args.map(n => "bits K.Int64 " + n).join(", ")} ]))) ${t})`, "(num 0)")}
`);
const lib = dir + "/src/Lib.antt", mods = readFileSync(lib, "utf8");
if (!mods.includes("mod Traces")) writeFileSync(lib, mods + "pub mod Traces\n");
const p = Bun.spawnSync([process.env.ANTT ?? "antt", "nf", "-j", "1", "--process-memory", "12GiB", "--shared", "--whole",
  "src/Traces.antt", "traces"], { cwd: dir, stderr: "pipe", maxBuffer: 512 << 20 });
if (!p.success) throw Error(p.stderr.toString().slice(-2000));
writeFileSync(dir + "/work/traces", p.stdout.toString() + "\n");

const { root } = loadCode(term + "/step");
const all = entries(path);
let rows = loadData(dir + "/work/traces");
for (const [i, { name, args }] of list.entries()) {
  const m = all[methods.findIndex(m => m.name === name)];
  const p = specialise(root, pair(zero, nil), fill(m.state, args.map(() => parameter(true)), parameter(), nil, parameter(true)));
  let states = rows.a, n = 0, live = 0;
  const c = start(p, states.a);
  for (;; n++) {
    if (!ended(states.a)) live++;
    states = states.b;
    if (states.k === 0) break;
    const next = execute(c, stats());
    if (!next) { console.log(name, args.join(","), "gives up at move", n + 1); break; }
    assert(equal(next, states.a), `${name}(${args}) differs from AnTT after move ${n + 1}`);
  }
  console.log(name, args.join(","), "agrees after each of", n, "moves;", live > n ? "not over yet" : live + " to its end");
  rows = rows.b;
}

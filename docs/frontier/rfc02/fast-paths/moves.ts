// EVAL_WORK=DIR bun moves.ts    count the moves of `string` between the points that its proof names, and write src/Moves.antt
//
// The machine runs `string` on a few numbers, and every move shows its two innermost calls. A point is a line of Julia's code
// that such a call has reached, so it stays where it is when a change of the definition makes the calls inside it shorter or
// longer. The numbers are proposals: AnTT checks each of them where a proof uses it.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { antt, project } from "../evaluator/find";

const here = import.meta.dir, work = resolve(process.env.EVAL_WORK ?? "");
if (!process.env.EVAL_WORK) throw Error("set EVAL_WORK to the work folder with DigitsImage.antt");
const image = work + "/DigitsImage.antt";
const string = readFileSync(image, "utf8").match(/^typeof⟨string⟩ = named (\d+) empty$/m)?.[1];
if (!string) throw Error("no string in " + image);

const samples = { zero: "0", one: "7", two: "12", three: "123", four: "1234", ten: "1234567890", minus: "(18446744073709551616 - 5)" };
type Sample = keyof typeof samples;
const dir = mkdtempSync(work + "/moves.");
function run() {
  mkdirSync(dir + "/src");
  writeFileSync(dir + "/antt-project.json", project("fast", { julia: resolve(here, "../definition") }));
  copyFileSync(image, dir + "/src/DigitsImage.antt");
  writeFileSync(dir + "/src/Lib.antt", "pub mod DigitsImage\npub mod Walk\n");
  writeFileSync(dir + "/src/Walk.antt", `from Prim.Native.Nat use ℕ, suc, zero, ◌-◌
from std.List use List, [], ◌∷◌
from std.Option use none, some
from julia.Choice use ours
from julia.Known use Int64
from julia.Maps use get
from julia.Meaning use run
from julia.Run use booted
from julia.State use State, Frame, start, bits, struct, named, empty, quiet
from fast.DigitsImage use image

inner : List Frame → List (List ℕ)
inner [] = []
inner (f ∷ []) = (f.pc ∷ f.body.name) ∷ []
inner (f ∷ g ∷ _) = (f.pc ∷ f.body.name) ∷ (g.pc ∷ g.body.name) ∷ []

look : State → List (List ℕ)
look s = elim (get (start 0) s.tasks) [ none ↦ [] | some t ↦ inner t.stack ]

-- until the run is over
walk : ℕ → State → List (List (List ℕ))
walk zero s = []
walk (suc n) s = elim s.over [ some _ ↦ [] | none ↦ look s ∷ walk n (run ours ((0, quiet) ∷ []) s) ]

${Object.entries(samples).map(([name, x]) => `pub of_${name} : List (List (List ℕ))
of_${name} = walk 9000 (booted image (struct (named ${string} empty) empty) [ bits Int64 ${x} ])`).join("\n\n")}
`);
}

// What `antt nf` prints is nested lists of numbers.
function walked(name: Sample): string[] {
  const p = Bun.spawnSync(["nice", "-n", "19", antt(), "nf", "--whole", "--process-memory", "6GiB", "src/Walk.antt", "of_" + name], { cwd: dir, maxBuffer: 1 << 28 });
  if (!p.success) throw Error(p.stderr.toString().slice(0, 2000));
  const states: string[] = [];
  let calls: string[] = [];
  for (const [, frame] of p.stdout.toString().matchAll(/\((\d[^()]*) ∷ \[\]\)|\[\]/g)) {
    if (!frame) { states.push(calls.join(" in ")); calls = []; continue; }
    const [pc, ...text] = frame.split(" ∷ ").map(Number);
    calls.push(String.fromCodePoint(...text) + ":" + pc);
  }
  states.pop();  // the end of the list of states
  if (!states.length || states.at(-1) !== "string:4") throw Error("string of " + samples[name] + " didn't come to its return");
  return states;
}

const runs: Partial<Record<Sample, string[]>> = {};
// the first move from `from` on whose innermost call is at `point`, or that call in the one around it
function at(name: Sample, point: string, from = 0): number {
  const states = runs[name] ??= walked(name);
  const n = states.findIndex((s, i) => i >= from && (s === point || s.startsWith(point + " in ")));
  if (n < 0) throw Error("string of " + samples[name] + " never comes to " + point + ". Has the image changed?");
  return n;
}
const over = (name: Sample) => (at(name, "string:4"), runs[name]!.length);

function count(): [string, number, string][] {
  // `split_sign` gives the magnitude and the sign.
  const sign = at("one", "split_sign:8");
  const nonzero = at("one", "ndigits0zpb:12", sign);
  const estimate = at("one", "+:3 in bit_ndigits0z:8", nonzero);
  const power = at("one", "bit_ndigits0z:12", estimate), read = at("one", "bit_ndigits0z:13", power);
  const width = at("one", "-:3 in -:14", read);
  // Every sample is at the same place up to here.
  for (const name of ["two", "three", "four", "ten"] as const)
    if (at(name, "-:3 in -:14") !== width) throw Error("the number of moves up to the width isn't the same for " + samples[name]);
  const minus = at("minus", "-:3 in -:14");
  const pair = at("two", "dec:145", width), paired = at("two", "dec:146", pair);
  if (paired - pair !== read - power) throw Error("the two tables take different numbers of moves");
  const last = at("three", "dec:146", width), next = at("four", "dec:145", at("four", "dec:146", width));
  const wide = at("ten", "dec:120", width);
  return [
    ["to_sign", sign - 1, "from the start to the magnitude and the sign"],
    ["to_nonzero", nonzero - sign - 1, "from there to the test for zero"],
    ["to_estimate", estimate - nonzero - 1, "to the wider of the two possible widths"],
    ["to_power", power - estimate, "to the table of powers of ten"],
    ["reading", read - power, "one reading of a table"],
    ["to_width", width - read - 1, "from the power to the width"],
    ["to_wide", wide - width - 1, "from the width to the test for more than 9 digits"],
    ["first_pair", pair - width, "from the width to the first pair of digits"],
    ["first_wide", at("ten", "dec:145", wide) - wide, "from that test to the first pair"],
    ["next_pair", next - at("four", "dec:146", width), "from a pair to the next"],
    ["end_one", over("one") - width, "from the width to the end, for one digit"],
    ["end_even", over("two") - paired, "from the last pair to the end"],
    ["end_odd", over("three") - last, "the same with one digit left over"],
    ["end_minus", over("minus") - at("minus", "dec:146", minus), "the same with a sign"],
    ["end_zero", over("zero"), "the whole run for zero"],
  ];
}

try {
  run();
  const counts = count();
  writeFileSync(here + "/src/Moves.antt", `-- Generated by moves.ts
-- How many moves \`string\` makes between the points that the proofs name
from Prim.Native.Nat use ℕ

${counts.map(([name, n, what]) => `-- ${what}\nabbrev pub ${name} : ℕ\n${name} = ${n}`).join("\n\n")}
`);
  console.log(counts.map(([name, n]) => name + " " + n).join("\n"));
} finally { rmSync(dir, { recursive: true, force: true }); }

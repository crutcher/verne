// Proposed bounds come from the tables. AnTT checks each claim directly
// from the image. Nothing in the proof trusts the evaluator or its trace.
import { strict as assert } from "node:assert";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { antt } from "../../evaluator/find";
import { prepare, type Runs } from "./run";
import { pool, lot, read, type Case } from "./lot";

const header = `from Prim.Native.Nat use ◌≤◌
from std.Path use refl, ◌≡◌
from std.Logic use ◌≢◌
from julia.State use sym
use text.TextBytes as TextBytes
from julia.Meaning use ended, came_back, fell
from julia.Driven use drive, Host, Talk
use own.Prefix as P
use own.Quick as Q
`;
const start = `
abbrev world : Host
world a = host (len a)

abbrev initial : Talk × State
initial = ([], booted image (elim (nth calls 0) [ some r ↦ r.0 | none ↦ sym [] ]) [])
`;

// For a new draw the raw JSON may supply the conjectures before publication.
function claim(c: Case) {
  if (process.env.RAW) {
    const r: Runs = JSON.parse(read(process.env.RAW + "/" + c.id + ".json"));
    return [r.lowRun, r.opRun].map(s => s.events[0]?.move ?? 0);
  }
  const row = read(import.meta.dir + "/results/images.tsv").split("\n")
    .map(l => l.split("\t")).find(r => r[0] === c.id);
  assert(row && row[1] === c.name && Number(row[3]) === c.moves);
  return [row[6], row[11]].map(x => x === "-" ? 0 : Number(x));
}

function split(policy: string, at: number) {
  assert(Number.isSafeInteger(at) && at > 0);
  const run = "P.revised Change." + policy + " careful world";
  return `
pub prefix_${policy} : (k : ℕ) → k ≤ ${at - 1} → ${run} k initial ≡ drive careful world k initial
prefix_${policy} = P.through Change.${policy} careful world ${at - 1} initial refl

pub split_${policy} : (${run} ${at} initial).1 ≢ (drive careful world ${at} initial).1
split_${policy} = P.apart Change.${policy} careful world ${at - 1} initial refl refl
`;
}

function whole(moves: number, policy: string) {
  return `
pub safe : Q.audit Change.${policy} careful host ${moves} 0 initial.1 ≡ true
safe = refl

pub identical : (p : Change.Policy) → Q.covers Change.${policy} p → (k : ℕ) →
    P.revised p careful world k initial ≡ drive careful world k initial
identical p sub = Q.unchanged Change.${policy} careful host p sub ${moves} [] initial.1 safe
` + (policy === "primitive" ? `
pub every_policy : (p : Change.Policy) (k : ℕ) →
    P.revised p careful world k initial ≡ drive careful world k initial
every_policy p = identical p (Q.all p)
` : `
pub for_operators : (k : ℕ) →
    P.revised Change.ordinary careful world k initial ≡ drive careful world k initial
for_operators = identical Change.ordinary (Q.self Change.ordinary)
`);
}

function theorem(c: Case) {
  const fixture = import.meta.dir + "/cases/" + c.id + ".antt";
  const extra = existsSync(fixture) ? read(fixture) : "";
  if (c.id === "C004") return extra;
  assert(lot.includes(c));
  const [low, op] = claim(c);
  assert([low, op].every(n => Number.isSafeInteger(n) && n >= 0 && n <= c.moves));
  if (!low) {
    assert(!op);
    return whole(c.moves, "primitive");
  }
  return split("primitive", low) + (op ? split("ordinary", op) : whole(c.moves, "ordinary")) + extra;
}

const ids = process.argv.slice(2);
assert(ids.length, "Give the image IDs to prove");
for (const id of ids) {
  const c = pool.find(c => c.id === id);
  assert(c);
  const dir = mkdtempSync(process.env.EVAL_WORK! + "/certificate-");
  prepare(dir, [c]);
  const file = "src/Run" + id + ".antt", run = read(dir + "/" + file);
  const entry = run.match(/^answer = report \w+ \(nth (\w+) (\d+)\)/m);
  assert(entry);
  const init = start.replace("nth calls 0", "nth " + entry[1] + " " + entry[2]);
  writeFileSync(dir + "/" + file, header + run + init + theorem(c));
  const begin = performance.now();
  console.log(id, dir);
  const p = Bun.spawnSync(["timeout", "-k", "2s", "114s", antt(), "check", "-j", "1",
    "--step-limit", "10000000000", "--process-memory", c.moves >= 180000 ? "5300MiB" : c.moves <= 55000 ? "1800MiB" : "3GiB", file],
    {cwd: dir, stdout: "pipe", stderr: "pipe"});
  const log = p.stdout.toString() + p.stderr.toString();
  writeFileSync(dir + "/verdict", log);
  const summary = log.split("\n").find(l => l.startsWith(file + ": ") && l.includes("0 rejected, 0 with holes"));
  if (!p.success || !summary) {
    console.error(log.slice(0, 1200));
    throw Error(id + " failed with status " + p.exitCode + ", see " + dir + "/verdict");
  }
  console.log(id, "accepted", ((performance.now() - begin) / 1000).toFixed(2), "s", summary.split(";")[0]);
}

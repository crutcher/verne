// Compile real methods and check them against the definition's own step.
//   STARTS=.../starts TERM_DIR=.../term OWN=.../own/src bun real.ts '*' s
// Add --join before two method names to check the two graphs as one program.
// STARTS and TERM_DIR as in ../melt/README.md. OWN is the folder of generated
// modules that ../one-evaluator/generate.ts prints, with Whole.antt in it.
// Without OWN this stops at `Checked step quiet program`. With it, each method
// also gets the theorem about `move ours`. Set VERDICT=1 without OWN to
// write data for the ordinary checker. That mode stops before evaluation.
import { cpSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { loadavg } from "node:os";

const here = import.meta.dir, { STARTS, TERM_DIR, OWN, EVAL_WORK } = process.env;
if (!STARTS || !TERM_DIR || !EVAL_WORK) throw Error("STARTS, TERM_DIR and EVAL_WORK are needed");
const root = resolve(EVAL_WORK, "melt-proof-real");
const data = process.env.VERDICT === "1";
const measure = process.env.MEASURE === "1";
if (data && (OWN || process.argv[2] === "--join")) throw Error("Data certificates go without OWN and --join");
const nice = (args: string[], cwd: string, out: "pipe" | "inherit" = "pipe") =>
  Bun.spawnSync(["nice", "-n", "19", ...args], { cwd, stdout: out, stderr: out, env: process.env });

// The dependencies, staged by check.ts, which also names the checker's mounts.
if (!nice(["bun", "check.ts"], here).success) throw Error("the theorem itself doesn't check");
const { mounts } = await Bun.file(resolve(here, "antt-project.json")).json();
const antt = process.env.ANTT ?? resolve(process.env.HOME ?? "/", ".local/share/rattle-toolchains/3237c149/antt");
const memory = process.env.MELT_MEMORY ?? "8GiB";
const project = async (name: string, extra: string[]) => {
  mkdirSync(`${root}/${name}/src`, { recursive: true });
  const all = { ...mounts, melted: here, ...Object.fromEntries(extra.map(x => [x, `${root}/${x}`])) };
  await Bun.write(`${root}/${name}/antt-project.json`, JSON.stringify({ name, mounts: all, "native-extensions": ["nat", "char", "string"] }));
};
await project("speed", []);
if (OWN) {
  await project("own", []);
  cpSync(OWN, `${root}/own/src`, { recursive: true });
  await project("last", ["own", "speed"]);
}
for (const [file, name] of [["step", "Step"], ["see", "See"]])
  await Bun.write(`${root}/speed/src/${name}.antt`, (await Bun.file(`${TERM_DIR}/${file}`).text()).replace("package.ops", "ops")
    .replace(new RegExp(`^abbrev ${file}·`, "gm"), `abbrev pub ${file}·`));

const last = (name: string) => `-- The compiled method, from its entry, for all arguments, all callers and all
-- heaps: it ends in the state that the definition reaches after x.moves moves.
from Prim.Native.Nat use ℕ, ◌≤◌, ◌+◌
from std.List use List, [], ◌∷◌
from std.Option use Option, some
from std.Path use ◌≡◌, refl, sym, subst
from julia.State use State, quiet
from julia.Choice use ours
from julia.Meaning use Log, run
from basis.Prefix use prefix
from terms.Term use Rep
from machine.Core use V, num, pair
from driver.Correct use Schedule
from own.Data use tState_State, tState_Input
from own.Whole use whole, eqWhole
from own.Finish use S, I, O, step, see
from last.Host use asks, asked, asked-ok, ok
from melted.Tree use Regs, build
from melted.Check use Checked
from melted.Equal use entrance
from melted.Residual use exec
from melted.Hit use hit, Quiet
from melted.Silent use Silent
from melted.Stamp use now
from melted.Turn use Same, drive
from melted.Table use graph, held, just, Known, table
use speed.Step
use speed.See
use speed.${name}

pub same : step ≡ Step.step
same = refl

pub compiled : (r : Regs) (s t : State) (l : Log) (at : ℕ) → t ≡ run ours (prefix l at) s →
    Rep tState_State t (build r ${name}.block·0.state) → (blocks moves : ℕ) → Quiet l at moves →
    let x = exec ${name}.program blocks moves ${name}.block·0 r in
    (x.moves ≤ moves) × Rep tState_State (run ours (prefix l (at + x.moves)) s) x.state
compiled r s t l at reached stands g n hush =
  hit (Rep tState_State) (Rep tState_Input) whole eqWhole ${name}.quiet
    (num 0, _, refl, refl, (num 0, num 0, refl, refl, refl))
    ${name}.program (subst (λ c. Checked c ${name}.quiet ${name}.program) (sym same) ${name}.checked)
    0 ${name}.block·0 refl r tt s t l at reached stands g n hush

pub alike : see ≡ See.see
alike = refl

-- A driver with this method in its table: the same states, counts and pauses
-- as the definition alone, for every state, log and budget. The guard matches
-- the whole state against the pattern of the entry.
pub driven : (blocks : ℕ) (s : State) (v : V) → S s v → (l : Log) (log : List V) → Schedule I l log → (b fuel : ℕ) →
    let checked = subst (λ c. Checked c ${name}.quiet ${name}.program) (sym same) ${name}.checked in
    let known = Known just S s.defs in
    let engine = graph just known step see ${name}.quiet ${name}.shown just (λ z. refl) ${name}.program checked ${name}.silent
      0 ${name}.block·0 refl blocks (entrance.0 ${name}.block·0.state) (λ v r good h. (entrance.1 ${name}.block·0.state v r h, tt)) in
    Same see asks S O s l b fuel just
      (drive just just step see asked log ${name}.quiet fuel (table just known step see ${name}.quiet ${name}.shown log [ engine ]) b b 0 v)
driven blocks s v stands l log sched b fuel =
  let checked = subst (λ c. Checked c ${name}.quiet ${name}.program) (sym same) ${name}.checked in
  let known = Known just S s.defs in
  held just just (λ z. refl) step see asked asks S I O ok asked-ok _ ${name}.shown (num 0, num 0, refl, refl, refl) refl s.defs
    [ graph just known step see ${name}.quiet ${name}.shown just (λ z. refl) ${name}.program checked ${name}.silent
      0 ${name}.block·0 refl blocks (entrance.0 ${name}.block·0.state) (λ v r good h. (entrance.1 ${name}.block·0.state v r h, tt)) ] s v stands (now s.defs) l log sched b fuel
`;

let failed = false;
if (OWN) cpSync(resolve(here, "fast/Host.antt"), `${root}/last/src/Host.antt`);
const args = process.argv.slice(2);
const join = args[0] === "--join";
if (join && args.length !== 3) throw Error("--join takes two methods");
const names = args.slice(join ? 1 : 0).map((m, i) => [m, `M${i}`] as const);
// With FAST=1, and only `s`, also the loop that ../melt-sink made of it. Its
// graph has no caller below and blocks at the same heads.
const fast = !!process.env.FAST;
if (fast && (!OWN || join || names.length !== 1 || names[0][0] !== "s")) throw Error("FAST=1 needs OWN, and the one method s");
if (fast) process.env.TOP = process.env.PATHS = "1";
const mods = { speed: ["Step", "See", ...(fast ? ["F0"] : [])], last: ["Host", ...(fast ? ["Loop", "Drive"] : [])] };
const modules = names.map(n => n[1]);
await Bun.write(`${root}/speed/src/Lib.antt`, [...mods.speed, ...modules, ...(join ? ["Joined"] : [])].map(m => `pub mod ${m}\n`).join(""));
if (OWN) await Bun.write(`${root}/last/src/Lib.antt`, [...mods.last, ...modules].map(m => `pub mod ${m}\n`).join(""));

function check(project: string, name: string, label: string) {
  const load = loadavg()[0].toFixed(2), from = performance.now();
  const p = nice([...(measure ? ["/usr/bin/time", "-f", "peak %M KiB"] : []), antt, "check", "-j", "1", "--process-memory", memory, ...(process.env.COLD ? ["--no-cache"] : []), `src/${name}.antt`], `${root}/${project}`);
  const said = (p.stdout.toString() + p.stderr).split("\n").filter(l => l && !l.includes("warning"));
  const verdict = p.success ? "accepted" : p.exitCode === 1 ? "REFUSED" : "no verdict";
  console.log(`${label}: ${verdict} in ${((performance.now() - from) / 1000).toFixed(1)} s`);
  if (measure) console.error(`${name} ${said.at(-1)}, load ${load}`);
  if (!p.success) { failed = true; console.log(said.slice(0, 5).map(l => l.slice(0, 600)).join("\n")); }
}

for (const [method, name] of names) {
  const out = nice(["bun", resolve(here, "emit.ts"), method], here);
  // An empty module would check even though no certificate was emitted.
  // A subprocess killed by a signal can have a null exit code.
  const marker = data ? "\nanswer = cond (verdict step quiet program witness) 1 0" : "\npub checked : Checked step quiet program\nchecked = ";
  if (!out.success || !out.stdout.includes(marker))
    throw Error(`No complete certificate for ${method} (${out.signalCode ?? out.exitCode})\n${out.stderr.toString().slice(-1200)}`);
  await Bun.write(`${root}/speed/src/${name}.antt`, out.stdout);
  if (data) {
    console.log(name, out.stderr.toString().trim().split("\n").slice(-2).join(" "));
    continue;
  }
  if (OWN) await Bun.write(`${root}/last/src/${name}.antt`, last(name));
  if (fast) {
    const loop = nice(["bun", resolve(here, "fast.ts"), method], here);
    if (!loop.success) throw Error("No loop: " + loop.stderr.toString().slice(-600));
    await Bun.write(`${root}/speed/src/F0.antt`, loop.stdout);
    for (const f of ["Loop", "Drive"]) cpSync(resolve(here, `fast/${f}.antt`), `${root}/last/src/${f}.antt`);
  }
  const counts = out.stderr.toString().trim().split("\n").slice(process.env.COUNT_SHORTCUTS ? -2 : -1).join(" ");
  if (join && !OWN) console.log(counts);
  else check(OWN ? "last" : "speed", name, counts);
  if (fast) check("last", "Drive", "the driver with melt-sink's loop");
}

if (join && !failed) {
  // Checking this file checks both imports as well as the relocated jumps.
  await Bun.write(`${root}/speed/src/Joined.antt`, `from native.List use length
from std.List use ◌++◌, map
from melted.Check use Checked
from melted.Library use lifted, together
from speed.Step use step
use speed.M0
use speed.M1

pub checked : Checked step M0.quiet (M0.program ++ map (lifted (length M0.program)) M1.program)
checked = together step M0.quiet M0.program M1.program M0.checked M1.checked
`);
  check("speed", "Joined", "joined");
}
process.exit(failed ? 1 : 0);

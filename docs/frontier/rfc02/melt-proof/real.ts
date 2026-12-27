// Compile real methods and check them against the definition's own step.
//   STARTS=.../starts TERM_DIR=.../term OWN=.../own/src bun real.ts '*' s
// STARTS and TERM_DIR as in ../melt/README.md. OWN is the folder of generated
// modules that ../one-evaluator/generate.ts prints, with Whole.antt in it.
// Without OWN this stops at `Checked step quiet program`. With it, each method
// also gets the theorem about `move ours`. EVAL_WORK takes some 100 MB.
import { cpSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const here = import.meta.dir, { STARTS, TERM_DIR, OWN, EVAL_WORK } = process.env;
if (!STARTS || !TERM_DIR || !EVAL_WORK) throw Error("STARTS, TERM_DIR and EVAL_WORK are needed");
const root = resolve(EVAL_WORK, "melt-proof-real");
const nice = (args: string[], cwd: string, out: "pipe" | "inherit" = "pipe") =>
  Bun.spawnSync(["nice", "-n", "19", ...args], { cwd, stdout: out, stderr: out });

// The dependencies, staged by check.ts, which also names the checker's mounts.
if (nice(["bun", "check.ts", "src", "check", "-j", "2", "src"], here).exitCode) throw Error("the theorem itself doesn't check");
const { mounts } = await Bun.file(resolve(here, "antt-project.json")).json();
const antt = process.env.ANTT ?? resolve(process.env.HOME ?? "/", ".local/share/rattle-toolchains/3237c149/antt");
const project = async (name: string, extra: string[]) => {
  mkdirSync(`${root}/${name}/src`, { recursive: true });
  const all = { ...mounts, ahead: undefined, melted: here, ...Object.fromEntries(extra.map(x => [x, `${root}/${x}`])) };
  delete all.ahead;
  await Bun.write(`${root}/${name}/antt-project.json`, JSON.stringify({ name, mounts: all, "native-extensions": ["nat", "char", "string"] }));
};
await project("speed", []);
if (OWN) {
  await project("own", []);
  cpSync(OWN, `${root}/own/src`, { recursive: true });
  await project("last", ["own", "speed"]);
}
const step = (await Bun.file(`${TERM_DIR}/step`).text()).replace("package.ops", "ops").replace(/^abbrev step·/gm, "abbrev pub step·");
await Bun.write(`${root}/speed/src/Step.antt`, step);

const last = (name: string) => `-- The compiled method, from its entry, for all arguments, all callers and all
-- heaps: it ends in the state that the definition reaches after x.moves moves.
from Prim.Native.Nat use ℕ, ◌≤◌, ◌+◌
from std.Path use ◌≡◌, refl, sym, subst
from julia.State use State, quiet
from julia.Choice use ours
from julia.Meaning use Log, run
from basis.Prefix use prefix
from terms.Term use Rep
from machine.Core use num
from own.Data use tState_State, tState_Input
from own.Whole use whole, eqWhole
from own.Finish use step
from melted.Tree use Regs, build
from melted.Check use Checked
from melted.Residual use exec
from melted.Hit use hit, Quiet
use speed.Step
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
`;

let failed = false;
const names = process.argv.slice(2).map((m, i) => [m, `M${i}`] as const);
for (const x of ["speed", "last"]) await Bun.write(`${root}/${x}/src/Lib.antt`, "pub mod Step\n".repeat(x === "speed" ? 1 : 0) + names.map(n => `pub mod ${n[1]}\n`).join(""));
for (const [method, name] of names) {
  const out = nice(["bun", resolve(here, "emit.ts"), method], here);
  await Bun.write(`${root}/speed/src/${name}.antt`, out.stdout);
  await Bun.write(`${root}/last/src/${name}.antt`, last(name));
  const from = performance.now();
  const p = nice([antt, "check", "-j", "1", `src/${name}.antt`], `${root}/${OWN ? "last" : "speed"}`);
  const said = (p.stdout.toString() + p.stderr).split("\n").filter(l => l && !l.includes("warning"));
  const counts = out.stderr.toString().trim().split("\n").at(-1);
  console.log(`${counts}: ${p.exitCode ? "REFUSED" : "accepted"} in ${((performance.now() - from) / 1000).toFixed(1)} s`);
  if (p.exitCode) { failed = true; console.log(said.slice(0, 5).map(l => l.slice(0, 600)).join("\n")); }
}
process.exit(failed ? 1 : 0);

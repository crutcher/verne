// Run from any directory with Bun. The Julia runs are observations.
// The proof reads the two fresh rc1 images and checks every stated tree.
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { antt, julia, project } from "../../evaluator/find";

const own = import.meta.dir;
const definition = resolve(own, "../../definition");
const work = process.env.EVAL_WORK;
if (!work) throw Error("Set EVAL_WORK to an existing scratch directory");
const batch = mkdtempSync(resolve(work, "rounding-"));
const src = resolve(batch, "src");
mkdirSync(src);
console.log("Scratch", batch);

function run(...args: string[]) {
  console.log("+", args.join(" "));
  const child = Bun.spawnSync(["nice", "-n", "19", "timeout", "110s", ...args], {
    cwd: own, stdout: "inherit", stderr: "inherit",
  });
  if (!child.success) throw Error("Command failed or timed out: " + args[0]);
}

const rc1 = julia();
const rc2 = process.env.JULIA_RC2 ?? homedir() + "/.local/opt/julia-1.14.0-rc2/bin/julia";
const flags = ["-O1", "--startup-file=no", "--threads=1"];
const reference = [...flags, "-C", "x86-64"];
run(rc1, ...reference, "trial.jl");
run(rc2, ...reference, "trial.jl");
run(rc2, ...flags, "--compiled-modules=existing", "trial.jl", "--asm");

for (const file of ["decision.jl", "math.jl"]) {
  run(rc1, ...reference, resolve(definition, "tools/export.jl"), "--batch", file, src);
}
writeFileSync(resolve(src, "Lib.antt"), "pub mod DecisionImage\npub mod MathImage\n");

// Supply all mounts in scratch space. The definition needs no local edits.
const base = resolve(batch, "definition");
mkdirSync(base);
cpSync(resolve(definition, "src"), resolve(base, "src"), { recursive: true });
writeFileSync(resolve(base, "antt-project.json"), project("julia"));
writeFileSync(resolve(batch, "antt-project.json"), project("batch", { julia: base }));
writeFileSync(resolve(own, "antt-project.json"), project("own", { julia: base, batch }));
run(antt(), "check", "--no-cache", "-j", "2", "--process-memory", "4GiB", "src");

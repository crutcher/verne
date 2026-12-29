// Reuse the pinned crate export and the loader from base-methods.
// Nothing here writes to the checkout.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { program } from "../base-methods/loop";
import { antt, project } from "../base-methods/project";

const cold = Bun.argv.includes("--cold");
const read = (file: string) => readFileSync(file, "utf8");
const base = (mod: string) => read(join(import.meta.dir, "../base-methods", mod + ".antt"));
const elapsed = (start: number) => ((performance.now() - start) / 1000).toFixed(1) + " s";

function run(mod: string, item?: string) {
  const start = performance.now();
  const args = [antt, item ? "nf" : "check", "-j", "1", "--step-limit", "320000000",
    "--process-memory", "9GiB", ...(item ? ["--whole"] : ["--no-advice"]),
    ...(cold ? ["--no-cache"] : []), "src/" + mod + ".antt", ...(item ? [item] : [])];
  const result = Bun.spawnSync(args, { cwd: project });
  const out = result.stdout.toString();
  const log = result.stderr.toString();
  writeFileSync(join(project, mod + ".out"), out);
  writeFileSync(join(project, mod + ".log"), log);
  if (!result.success) throw Error(mod + " failed. See " + project + "\n" + (log + out).slice(-2000));
  console.log(mod, elapsed(start), cold ? "(no cache)" : "(cache allowed)");
  return out;
}

function include(mod: string, text: string) {
  appendFileSync(join(project, "src/Lib.antt"), "pub mod " + mod + "\n");
  writeFileSync(join(project, "src", mod + ".antt"), text);
}

for (const m of ["Reduce", "Call", "Bake", "Tie", "Fuel", "Program", "LoopSource",
  "Spine", "Turn", "Induct", "Effects", "Conclusion"]) include(m, base(m));

// The normal form only proposes a starting process. Tie.loaded checks it
// against the load of the actual prelude inside the final proof.
const literal = run("Bake", "baked").trim().replace(/^λ ⦃this_target⦄\. /, "")
  .replaceAll("std.List.◌∷◌", "(◌∷◌)").replaceAll("std.List.[]", "[]");
include("Image", `from RattleGenerated.Prelude use ThisTarget
mod Image ⦃this_target : ThisTarget⦄ where
from Rattle.eval.specs.Process use Process
from std.List use [], ◌∷◌
abbrev pub image : Process
image = ${literal}
`);

for (const mod of ["Early", "Pair"]) {
  const source = read(join(import.meta.dir, mod.toLowerCase() + ".jl"));
  include(mod + "Program", program(source).replace("mod Program", "mod " + mod + "Program"));
  include(mod + "Source", base("LoopSource").replace("mod LoopSource", "mod " + mod + "Source")
    .replace("Rattle.Program", "Rattle." + mod + "Program"));
}

const proofs = ["Guard", "Rule", "Driver", "Across", "Sum", "Example", "Route", "Final",
  "Fail", "Frame", "Early", "Tuple", "Observe", "Pause"];
for (const mod of proofs) include(mod, read(join(import.meta.dir, mod + ".antt")));
include("All", `from RattleGenerated.Prelude use ThisTarget
mod All ⦃this_target : ThisTarget⦄ where
` + ["Conclusion", ...proofs].map(m => "use Rattle." + m + " as m" + m + "\n").join(""));
run("All");
console.log("Checked", proofs.join(", "), "and Conclusion");

const start = performance.now();
const bench = Bun.spawnSync(["bun", join(import.meta.dir, "bench/run.ts")], { stdout: "inherit", stderr: "inherit" });
if (!bench.success) throw Error("Evaluator comparison failed");
console.log("Evaluator comparison", elapsed(start));

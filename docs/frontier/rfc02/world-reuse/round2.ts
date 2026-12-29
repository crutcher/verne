// Check the journal against the same evaluator and loop theorem as the
// independent experiments. Only the temporary project receives generated files.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { antt, project } from "../base-methods/project";

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: { cold: { type: "boolean" }, image: { type: "string" } },
});
if (values.cold && values.image) throw Error("A cold run regenerates the image");
const loop = "8eee8cf05d0f7351b00161dd031d958fd576e51e";
const local = (name: string) => readFileSync(join(import.meta.dir, name + ".antt"), "utf8");
function neighbour(name: string) {
  const result = Bun.spawnSync(
    ["git", "show", loop + ":docs/frontier/rfc02/loop-by-result/" + name + ".antt"],
    { cwd: import.meta.dir, env: { ...process.env, GIT_NO_LAZY_FETCH: "1" } },
  );
  if (!result.success) throw Error("Need the local loop-by-result commit " + loop);
  return result.stdout.toString();
}
function include(mod: string, src: string) {
  appendFileSync(join(project, "src/Lib.antt"), "pub mod " + mod + "\n");
  writeFileSync(join(project, "src", mod + ".antt"), src);
}
function check(mod: string, term?: string) {
  const args = [antt, term ? "nf" : "check", "-j", "1", "--step-limit", "320000000",
    "--process-memory", "9GiB", term ? "--whole" : "--no-advice"];
  if (values.cold) args.push("--no-cache");
  args.push("src/" + mod + ".antt");
  if (term) args.push(term);
  console.log(args.join(" "));
  const start = performance.now();
  const result = Bun.spawnSync(args, { cwd: project, stdout: "pipe", stderr: "pipe" });
  const out = result.stdout.toString();
  const log = result.stderr.toString();
  writeFileSync(join(project, mod + ".log"), log);
  writeFileSync(join(project, mod + ".out"), out);
  if (!result.success) throw Error("See " + mod + ".log and .out in " + project + "\n" + (log + out).slice(-1600));
  console.log(log.slice(0, 220), ((performance.now() - start) / 1000).toFixed(1) + "s");
  return out;
}
for (const m of ["Reduce", "Call", "Bake", "Tie", "Fuel", "Program", "LoopSource",
  "Spine", "Turn", "Induct", "Effects", "Conclusion"]) include(m, local("../base-methods/" + m));
// The normal form only proposes a starting process. Tie.loaded checks it
// against the load of the actual prelude inside the final proof.
const baked = values.image ? readFileSync(values.image, "utf8") : check("Bake", "baked");
const literal = baked.trim().replace(/^λ ⦃this_target⦄\. /, "")
  .replaceAll("std.List.◌∷◌", "(◌∷◌)").replaceAll("std.List.[]", "[]");
if (!literal.startsWith("record {")) throw Error("Expected a printed process");
include("Image", `from RattleGenerated.Prelude use ThisTarget
mod Image ⦃this_target : ThisTarget⦄ where
from Rattle.eval.specs.Process use Process
from std.List use [], ◌∷◌
abbrev pub image : Process
image = ${literal}
`);
for (const name of ["Guard", "Rule", "Driver", "Across", "Sum", "Example", "Route", "Fail"]) {
  include(name, neighbour(name));
}
for (const name of ["Replay", "Selection", "Delta", "Window", "Growth", "Operands", "Twice"]) {
  include(name, local("src/" + name));
}
const proofs = ["Questions", "Chosen", "Paths", "Journal", "Reuse", "Histories", "Later",
  "Values", "Watch", "Ordinary", "Trial", "Nested", "Resume", "Sequence", "Blockers", "Tally", "Saved", "Replace", "Recording", "Ambiguity"];
for (const name of proofs) include(name, local("src2/" + name));
include("Checks", ["from RattleGenerated.Prelude use ThisTarget", "mod Checks ⦃this_target : ThisTarget⦄ where",
  ...proofs.map(name => "use Rattle." + name + " as check" + name), ""].join("\n"));
check("Checks");
console.log("Checked", proofs.join(", "));

// Use the very same source archive, type translation and library mounts
// as the proofs being transported. All generated files stay in the project.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { antt, project } from "../base-methods/project";
import { families } from "./rows";

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: { cold: { type: "boolean" }, quick: { type: "boolean" }, image: { type: "string" } },
});
const local = (name: string) => readFileSync(join(import.meta.dir, name + ".antt"), "utf8");
function put(mod: string, text: string) {
  appendFileSync(join(project, "src/Lib.antt"), "pub mod " + mod + "\n");
  writeFileSync(join(project, "src", mod + ".antt"), text);
}
function check(mod: string, term?: string) {
  const args = [antt, term ? "nf" : "check", "-j", "1", "--step-limit", "320000000", "--process-memory", "9GiB"];
  if (term) args.push("--whole");
  else args.push("--no-advice");
  if (!term && values.cold) args.push("--no-cache");
  args.push("src/" + mod + ".antt");
  if (term) args.push(term);
  console.log(args.join(" "));
  const result = Bun.spawnSync(args, { cwd: project, stdout: "pipe", stderr: "pipe" });
  const out = result.stdout.toString();
  const log = result.stderr.toString();
  writeFileSync(join(project, mod + ".log"), log);
  writeFileSync(join(project, mod + ".out"), out);
  console.log((term ? log : log + out).slice(-1500));
  if (!result.success) throw Error("See " + mod + ".log and .out in " + project);
  return out;
}
const base = (mod: string) => local("../base-methods/" + mod);
for (const m of ["Reduce", "Call"]) put(m, base(m));
const modules = ["Twice", "Replay", "Selection", "Delta", "Window", "Growth", "Operands", "Example", "Visible", "Cells"];
if (!values.quick) {
  for (const m of ["Bake", "Tie", "Rows"]) put(m, base(m));
  // As in base-methods, Tie.loaded checks this text against the real load.
  const baked = values.image ? readFileSync(values.image, "utf8") : check("Bake", "baked");
  const literal = baked.trim().replace(/^λ ⦃this_target⦄\. /, "")
    .replaceAll("std.List.◌∷◌", "(◌∷◌)").replaceAll("std.List.[]", "[]");
  if (!literal.startsWith("record {")) throw Error("Expected a printed process");
  put("Image", `from RattleGenerated.Prelude use ThisTarget
mod Image ⦃this_target : ThisTarget⦄ where
from Rattle.eval.specs.Process use Process
from std.List use [], ◌∷◌
abbrev pub image : Process
image = ${literal}
`);
  for (const m of ["Extension", "Guard", "Contrast"]) put(m, local("src/" + m));
  put("Families", families(base("Rows")));
  modules.push("Families");
}
for (const m of modules) if (m !== "Families") put(m, local("src/" + m));
put("WorldStudy", `from RattleGenerated.Prelude use ThisTarget
mod WorldStudy ⦃this_target : ThisTarget⦄ where
pub from Rattle.Twice use winners
pub from Rattle.Replay use replay
pub from Rattle.Window use reuse
pub from Rattle.Visible use stillRuns
pub from Rattle.Example use transfer, blocked, warmReplay, oldReplay
pub from Rattle.Cells use different
${values.quick ? "" : "pub from Rattle.Families use keeprow01\npub from Rattle.Contrast use changed"}
`);
check("WorldStudy");
if (!values.quick) console.log("Verified all 117 cards, edit laws and transported observations.");

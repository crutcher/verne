// Export a partial table, then check the reuse examples with the real
// scanner, theorem template and definition. See README.md.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { antt, julia, project } from "../../../evaluator/find";

const here = import.meta.dir, root = resolve(here, "../../..");
const work = mkdtempSync(join(process.env.EVAL_WORK!, "reuse."));
console.log(work);
const src = join(work, "src");
mkdirSync(src);
function run(cmd: string[]) {
  const p = Bun.spawnSync(cmd, { cwd: work, stdout: "inherit", stderr: "inherit" });
  if (!p.success) throw Error(cmd.join(" "));
}
run([julia(), "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64",
  join(here, "../export.jl"), "--batch", join(here, "reuse.jl"), work]);
const image = readFileSync(join(work, "ReuseImage.antt"), "utf8");
writeFileSync(join(src, "ProgramsImage.antt"), image);
const clients = ["Common", "Local", "Reads", "FloatTerms", "Scan", "BranchScan"];
for (const name of clients) copyFileSync(join(root, "unknown-inputs/src", name+".antt"), join(src, name+".antt"));
copyFileSync(join(root, "evaluator/theorem/Claim.antt"), join(src, "Claim.antt"));
const smoke = readFileSync(join(here, "Smoke.antt"), "utf8").replace(/FN_(\w+)/g, (_, name) => {
  const found = image.match(new RegExp("  a_function '#" + name + "' 2,  -- (\\d+) typeof"));
  if (!found) throw Error("missing function " + name);
  return found[1]!;
});
const parent = image.match(/  -- (\d+) Parent$/m);
if (!parent) throw Error("missing Parent");
writeFileSync(join(src, "Smoke.antt"), smoke.replace("PARENT_ID", parent[1]!));
writeFileSync(join(src, "Lib.antt"), ["ProgramsImage", ...clients, "Claim", "Smoke"].map(n => "pub mod "+n+"\n").join(""));
writeFileSync(join(work, "antt-project.json"), project("unknown", {julia: join(root, "definition")}));
run([antt(), "check", "-j", "1", "--process-memory", "3GiB",
  ...(process.argv.includes("--no-cache") ? ["--no-cache"] : []), "src"]);

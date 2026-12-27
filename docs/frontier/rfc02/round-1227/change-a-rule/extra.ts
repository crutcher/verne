// Export the optional controls only. Keep generated images in EVAL_WORK.
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
import { antt, julia, project } from "../../evaluator/find";
import { read } from "./lot";

const here = import.meta.dir, rfc = resolve(here, "../../");
const dir = process.argv[2] ?? mkdtempSync(process.env.EVAL_WORK! + "/extra-");
const src = dir + "/src";
mkdirSync(src, {recursive: true});
console.log(dir);
function run(limit: number, cmd: string[]) {
  const p = Bun.spawnSync(["timeout", "-k", "2s", String(limit), ...cmd], {cwd: dir, stdout: "pipe", stderr: "pipe"});
  const result = p.stdout.toString() + p.stderr.toString();
  console.log(result.split("\n").map(s => s.slice(0, 280)).slice(0, 15).join("\n"));
  assert(p.success);
}
if (!process.argv[2]) run(185, [julia(), "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64",
    rfc + "/definition/tools/export.jl", "--batch", here + "/Extra.jl", src]);
const calls = read(src + "/ExtraImage.antt").split("\ncalls = [")[1].split("\n]")[0];
for (let i = 0; i < 8; ++i) assert(calls.includes("-- " + i + " t00" + (i + 1) + "()"));
writeFileSync(dir + "/antt-project.json", project("many", {julia: rfc + "/definition", own: here}));
writeFileSync(src + "/Lib.antt", "pub mod Claim\npub mod ExtraImage\npub mod Extra\n");
copyFileSync(rfc + "/evaluator/theorem/Claim.antt", src + "/Claim.antt");
copyFileSync(here + "/cases/Extra.antt", src + "/Extra.antt");
const args = ["-j","1","--process-memory","3GiB","src/Extra.antt"];
run(100, [antt(), "check", ...args]);
run(60, [antt(), "nf", ...args, "cuts"]);

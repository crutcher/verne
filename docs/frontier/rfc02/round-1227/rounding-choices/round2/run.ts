// Export the frozen tests, then ask AnTT to certify the entire choice
// tree of each assertion. A bad hint or insufficient fuel stops the run.
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { antt, julia, project } from "../../../evaluator/find";

const here = import.meta.dir, def = resolve(here, "../../../definition");
const scratch = process.env.EVAL_WORK;
if (!scratch) throw Error("Set EVAL_WORK to an existing scratch directory");
const work = mkdtempSync(resolve(scratch, "panel-")), src = resolve(work, "src");
const batch = resolve(work, "panel"), base = resolve(work, "definition");
console.log("Scratch", work);
function run(...args: string[]) {
  const child = Bun.spawnSync(["timeout", "110s", ...args], {
    cwd: work, stdout: "inherit", stderr: "inherit",
  });
  if (!child.success) throw Error("Failed or timed out: " + args.join(" "));
}

const flags = ["-O1", "--startup-file=no", "--threads=1"];
const ref = [...flags, "-C", "x86-64"];
const rc2 = process.env.JULIA_RC2 ?? homedir() + "/.local/opt/julia-1.14.0-rc2/bin/julia";
const panel = resolve(here, "panel.jl");
const call = 'answers = map(f->f(), (t001,t002,t003,t004,t005,t006,t007,t008,t009,t010))';
const show = call + '; println(VERSION, " ", answers)';
run(julia(), ...ref, "-L", panel, "-e", show + "; @assert all(answers)");
run(rc2, ...flags, "-L", panel, "-e", show);
run(julia(), ...ref, resolve(here, "targets.jl"));
run(julia(), ...ref, resolve(here, "hints.jl"), resolve(def, "tools/toy.jl"), "hints");

for (const root of [work, batch, base]) mkdirSync(resolve(root, "src"), { recursive: true });
cpSync(resolve(def, "src"), resolve(base, "src"), { recursive: true });
cpSync(resolve(here, "../src/Fork.antt"), resolve(src, "Fork.antt"));
for (const name of ["All.antt", "Power.antt"]) cpSync(resolve(here, name), resolve(src, name));
writeFileSync(resolve(base, "antt-project.json"), project("julia"));
writeFileSync(resolve(batch, "antt-project.json"), project("batch", { julia: base }));
writeFileSync(resolve(work, "antt-project.json"), project("own", { julia: base, batch }));
run(julia(), ...ref, resolve(def, "tools/export.jl"), "--batch", panel, resolve(batch, "src"));
writeFileSync(resolve(batch, "src/Lib.antt"), "pub mod PanelImage\n");
const image = readFileSync(resolve(batch, "src/PanelImage.antt"), "utf8");
const order = [...image.matchAll(/\(struct typeof⟨t(\d+)⟩ empty, .*-- (\d+) t\d+\(/g)];
const masks = readFileSync(resolve(work, "hints"), "utf8").split("\n").slice(0, -1);
const fuel = [6900, 5400, 3100, 37000, 10000, 13000, 18000, 17000, 64, 3900];
if (order.length !== 10 || masks.length !== 10) throw Error("Check the export and hints");
function theorem(i: number) {
  if (+order[i][1] !== i + 1 || +order[i][2] !== i) throw Error("Unexpected call order");
  const mask = masks[i];
  const bits = [...mask].map(c => String(c === "=")).join(", ");
  const list = bits ? `[ ${bits} ]` : "[]";
  console.log("t" + String(i + 1).padStart(3, "0"), mask, 2 ** mask.length);
  return `pub test${i + 1} : Claim (entry ${i}) ${fuel[i]} ${mask.length}
test${i + 1} = verify (entry ${i}) ${fuel[i]} ${list} refl\n`;
}

// Three small batches permit fresh checks under the per-process limit.
writeFileSync(resolve(src, "Lib.antt"), "pub mod Fork\npub mod All\npub mod Power\npub mod A\npub mod B\npub mod C\n");
const imports = `from std.List use [], ◌∷◌
from std.Bool use true, false
from std.Path use refl
from own.All use Claim, entry, verify\n\n`;
function check(file: string) {
  run(antt(), "check", "--no-cache", "--step-limit", "140000000", "-j", "1", "--process-memory", "4GiB", file);
}
for (const [part, indices] of Object.entries({ A: [0, 1, 2], B: [3, 6], C: [4, 5, 7, 8, 9] })) {
  const file = "src/" + part + ".antt";
  writeFileSync(resolve(work, file), imports + indices.map(theorem).join("\n"));
  check(file);
}
check("src/Power.antt");
console.log("Ten model checks passed.", masks.reduce((n, m) => n + m.length, 0), "choices across separate runs.");

// Reuse the pinned crate export and the loader from base-methods.
// Nothing here writes to the checkout.
import { witnesses } from "./verified/load";
import { link } from "./verified/link";
import { appendFileSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cases, verifiedCases, emit } from "./emit";
import { primitiveRows } from "./certify";
import { analyse, compile } from "./native/compile";
import { antt, project } from "../base-methods/project";
import { measure } from "./measure";

const cold = Bun.argv.includes("--cold");
const read = (file: string) => readFileSync(file, "utf8");
const all = Bun.argv.includes("--measure");
const verify = Bun.argv.includes("--verified");
const argv = Bun.argv.slice(2).filter(arg => arg !== "--verified" && arg !== "--cold" && arg !== "--measure");
if (argv.length && !(!verify && !all && argv.length === 3 && argv[0] === "--one")) {
  throw Error("Usage: bun run.ts [--cold] [--verified [--measure] | --one function.jl listing.txt]");
}
const selected = argv.length ? [{ id: "chosen", input: read(argv[1]!), listing: read(argv[2]!) }] :
  (verify ? verifiedCases : cases).map(id => ({ id, input: read(join(import.meta.dir, "cases/" + id + ".jl")),
    listing: read(join(import.meta.dir, "bench/ir/" + id + ".txt")) }));
// Reject unsuitable listings before normalizing a new prelude.
const plan = selected.map(item => ({ ...item, routes: analyse(item.listing).routes }));
const base = (mod: string) => read(join(import.meta.dir, "../base-methods", mod + ".antt"));
const elapsed = (start: number) => ((performance.now() - start) / 1000).toFixed(1) + " s";

function run(mod: string, item?: string) {
  const start = performance.now();
  const args = [antt, item ? "nf" : "check", "-j", "1", "--step-limit", "320000000",
    "--process-memory", "7GiB", ...(item ? ["--whole"] : ["--no-advice"]),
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

for (const m of ["Reduce", "Call"]) include(m, base(m));

if (verify) {
  // Undo the extra unfolding permission in the shared standalone
  // project before using it. Only the public head_at-is is needed.
  cpSync(join(project, "crates/verne/eval/specs/Unheld.antt"), join(project, "src/eval/specs/Unheld.antt"));
  for (const m of ["Bake", "Cuts", "Tie"]) include(m, read(join(import.meta.dir, "verified/" + m + ".antt")));
  witnesses(run("Bake", "proposal"), include);
} else {
  for (const m of ["Bake", "Tie"]) include(m, base(m));
  const literal = run("Bake", "baked").trim().replace(/^λ ⦃this_target⦄\. /, "")
    .replaceAll("std.List.◌∷◌", "(◌∷◌)").replaceAll("std.List.[]", "[]");
  include("Image", `from RattleGenerated.Prelude use ThisTarget
mod Image ⦃this_target : ThisTarget⦄ where
from Rattle.eval.specs.Process use Process
from std.List use [], ◌∷◌
abbrev pub image : Process
image = ${literal}
`);
}

for (const m of ["Guard", "Rule", "Frame", "Driver"])
  include(m, read(join(import.meta.dir, "../loop-by-result/" + m + ".antt")));
for (const m of ["Replay", "Engine", "Primitive", "Compiler", "Dispatch"])
  include(m, read(join(import.meta.dir, m + ".antt")));

const listings: string[] = [];
include("Words", primitiveRows());
const names = ["Dispatch", "Words"];
if (verify) {
  for (const lib of ["history", "verified", "plan", "playback", "jump", "entry", "resume", "invoke"]) {
    const from = lib === "verified" ? "verified" : "verified/" + lib;
    cpSync(join(import.meta.dir, from, "specs"), join(project, "src", lib, "specs"), { recursive: true });
    include(lib, "pub mod specs\n");
  }
  for (const m of ["Bridge", "Restore", "Start"]) include(m, read(join(import.meta.dir, "verified/" + m + ".antt")));
}
const summary = ["case\tpaths\tfuel/steps per path\tgenerated lines"];
for (const { id, input, listing, routes } of plan) {
  listings.push(listing);
  const mod = emit(id, include, listing, input);
  const size = read(join(project, "src", mod + ".antt")).trimEnd().split("\n").length;
  const costs = routes.map(r => r.fuel + "/" + r.steps).join(" ");
  names.push(mod);
  if (verify) {
    include("Check" + id, link(id));
    names.push("Check" + id);
  }
  summary.push([id, routes.length, costs, size].join("\t"));
}
if (!argv.length) {
  include("Stale", read(join(import.meta.dir, "Stale.antt")));
  names.push("Stale");
}
include("All", `from RattleGenerated.Prelude use ThisTarget
mod All ⦃this_target : ThisTarget⦄ where
` + names.map(m => "use Rattle." + m + " as m" + m + "\n").join(""));
run("All");
// This measurement adapter is outside the proof. In verified mode
// it calls the same jump functions whose contracts the proof uses.
writeFileSync(join(project, "generated.rt"), compile(verify ? listings.slice(0, cases.length) : listings, verify ? cases : undefined));
writeFileSync(join(project, "paths.tsv"), summary.join("\n") + "\n");
console.log(summary.join("\n"));
console.log("Project and Rattle output in", project);
if (all) measure(project, verify);

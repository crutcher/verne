// Reuse the pinned crate export and the loader from base-methods.
// Nothing here writes to the checkout.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cases, emit } from "./emit";
import { primitiveRows } from "./certify";
import { analyse, compile } from "./native/compile";
import { antt, project } from "../base-methods/project";
import { measure } from "./measure";

const cold = Bun.argv.includes("--cold");
const read = (file: string) => readFileSync(file, "utf8");
const all = Bun.argv.includes("--measure");
const argv = Bun.argv.slice(2).filter(arg => arg !== "--cold" && arg !== "--measure");
if (argv.length && !(!all && argv.length === 3 && argv[0] === "--one")) {
  throw Error("Usage: bun run.ts [--cold] [--measure | --one function.jl listing.txt]");
}
const selected = argv.length ? [{ id: "chosen", input: read(argv[1]!), listing: read(argv[2]!) }] :
  cases.map(id => ({ id, input: read(join(import.meta.dir, "cases/" + id + ".jl")),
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

for (const m of ["Reduce", "Call", "Bake", "Tie"]) include(m, base(m));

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

for (const m of ["Guard", "Rule", "Frame", "Driver"])
  include(m, read(join(import.meta.dir, "../loop-by-result/" + m + ".antt")));
for (const m of ["Replay", "Engine", "Primitive", "Compiler", "Dispatch"])
  include(m, read(join(import.meta.dir, m + ".antt")));

const listings: string[] = [];
include("Words", primitiveRows());
const names = ["Dispatch", "Words"];
const summary = ["case\tpaths\tfuel/steps per path\tgenerated lines"];
for (const { id, input, listing, routes } of plan) {
  listings.push(listing);
  const mod = emit(id, include, listing, input);
  const size = read(join(project, "src", mod + ".antt")).trimEnd().split("\n").length;
  const costs = routes.map(r => r.fuel + "/" + r.steps).join(" ");
  names.push(mod);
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
// Emit the native prototype only after checking the mathematical program.
// Its translation to Rattle and machine code remains outside the proof.
writeFileSync(join(project, "generated.rt"), compile(listings));
writeFileSync(join(project, "paths.tsv"), summary.join("\n") + "\n");
console.log(summary.join("\n"));
console.log("Project and Rattle output in", project);
if (all) measure(project);

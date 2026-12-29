import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { antt, project } from "./project";
import { vocabulary, unaryExtension } from "./formulas";
import { pairs, searches } from "./pairs";
import { propose, question, scan } from "./proof";
import { program, layout, spine, infer, certificate, effects, conclusion } from "./loop";
import { report } from "./table";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: {
    cold: { type: "boolean" }, loop: { type: "string" },
    input: { type: "string" }, image: { type: "string" },
  },
  allowPositionals: true,
});
const read = (path: string) => readFileSync(path, "utf8");
const write = (name: string, text: string) => writeFileSync(join(project, name), text);
const put = (mod: string, text: string) => write("src/" + mod + ".antt", text);
const local = (name: string) => read(join(import.meta.dir, name));
if (positionals.length && values.input) throw Error("Choose one signature or an input file");
function questions(text: string) {
  return text.trim().split(/\r?\n/).slice(1).map(line => {
    const [name, signature, extra] = line.split("\t");
    if (!name || !signature || extra !== undefined) throw Error("Expected two fields in " + line);
    return question(name, signature);
  });
}
const main = positionals.length
  ? [question(positionals[0]!, positionals.slice(1).join(" "))]
  : questions(values.input ? read(values.input) : local("asked.tsv"));
if (!main.length) throw Error("No signatures");
const study = !values.input && !positionals.length;
if (values.loop && !study) throw Error("Choose either a loop or call signatures");
const extra = study ? pairs() : [];
const checked = study ? questions(local("checked.tsv")) : [];
const tuples = study ? searches() : [];
const transfer = study ? questions(local("transfer.tsv")) : [];
const qs = main.concat(extra, checked, tuples, transfer);
const additions = unaryExtension();
const fs = vocabulary().concat(additions).filter(f => qs.some(q => q.signature === f.signature));

function run(mod: string, item?: string) {
  const args = [antt, item ? "nf" : "check", "-j", "1", "--step-limit", "320000000",
    "--process-memory", "10GiB"];
  if (item) args.push("--whole");
  else args.push("--no-advice");
  if (!item && values.cold) args.push("--no-cache");
  args.push(`src/${mod}.antt`);
  if (item) args.push(item);
  console.log(args.slice(1).join(" "));
  const start = performance.now();
  const result = Bun.spawnSync(args, {
    cwd: project, stdout: "pipe", stderr: "pipe",
  });
  const log = result.stderr.toString().trim();
  write(mod + ".log", log + "\n");
  const output = result.stdout.toString();
  write(mod + ".out", output);
  if (!result.success) {
    console.error((log + "\n" + output).slice(0, 1500));
    throw Error("See " + mod + ".log and .out in " + project);
  }
  console.log(((performance.now() - start) / 1000).toFixed(2), "s", Math.ceil((result.resourceUsage?.maxRSS ?? 0) / 1024), "KiB peak RSS");
  return output;
}

function include(modules: string[], generated: string[]) {
  const declarations = [...modules, ...generated].map(m => "pub mod " + m + "\n").join("");
  appendFileSync(join(project, "src/Lib.antt"), declarations);
  for (const mod of modules) put(mod, local(mod + ".antt"));
}

const files = new Map<string, string>();
function generate(mod: string, text: string) {
  put(mod, text);
  files.set(mod + ".antt", text);
}
function verify() {
  for (const [file, generated] of files) {
    if (local(file) !== generated) throw Error("Regeneration differs. Compare " + file + " in " + project);
  }
  console.log("Reproduced " + [...files.keys()].join(", "));
}

include(["Reduce", "Call", "Bake", "Tie"], ["Image"]);
// The printer writes the target binder and qualified list constructors.
// The new module supplies that binder. Use prefix notation for cons.
const baked = values.image ? read(values.image) : run("Bake", "baked");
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
// Instantiate the same modules for each program. Only module declarations
// and imports change. Check the three families together under --no-cache.
function loop(text: string, prefix = "") {
  const modules = ["Program", "LoopSource", "Spine", "Turn", "Induct", "Effects", "Conclusion"];
  include([], modules.map(m => prefix + m));
  function emit(mod: string, contents: string) {
    if (!prefix) {
      if (mod === "LoopSource" || mod === "Induct") put(mod, contents);
      else generate(mod, contents);
      return;
    }
    const imports = new RegExp("^(mod |from Rattle\\.)(" + modules.join("|") + ") ", "gm");
    put(prefix + mod, contents.replace(imports, "$1" + prefix + "$2 "));
  }
  emit("Program", program(text));
  emit("LoopSource", local("LoopSource.antt"));
  const p = layout(run(prefix + "LoopSource", "body"));
  emit("Spine", spine(p));
  const g = infer(run(prefix + "Spine", "changes"));
  console.log("Candidate sum", g.potential, "with fuel", 2 + p.prologue + p.leave, "+", p.turn, "* k",
    "and type counts", g.installed, g.before, g.after, "guard body", g.address);
  emit("Turn", certificate(p, g));
  emit("Induct", local("Induct.antt"));
  emit("Effects", effects(p, g));
  emit("Conclusion", conclusion(p, g));
}

if (study) {
  include(["Fuel"], []);
  loop(values.loop ? read(values.loop) : local("sum.jl"));
  if (values.loop) {
    run("Conclusion");
    console.log("Checked the loop and fuel threshold in src/Conclusion.antt");
    process.exit(0);
  }
  loop(local("affine.jl"), "Affine");
  loop(local("squares.jl"), "Squares");
}
const batches = scan(qs, fs);
include(study ? ["Digits", "Threshold", "Study"] : [],
  [...batches.map(b => b.mod), "Rows"]);

const prints = batches.map(({ mod, source, count }) => {
  put(mod, source);
  return { print: run(mod, "batch"), count };
});
const { proof, table } = propose(qs, fs, prints, main.length);
generate("Rows", proof);
run(study ? "Study" : "Rows");

const text = report(table, proof);
write("TABLE.md", text);
if (!study) console.log(text);
else {
  files.set("TABLE.md", text);
  verify();
}
if (table.some(r => !r.id)) process.exitCode = 2;

// The proof, the corpus screen and the negative controls run independently.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { antt, julia, project } from "../../../evaluator/find";

const here = import.meta.dir, def = resolve(here, "../../../definition");
if (!process.env.EVAL_WORK) throw Error("Set EVAL_WORK to a scratch directory");
const work = mkdtempSync(resolve(process.env.EVAL_WORK, "choices-"));
const flags = ["-O1", "--startup-file=no", "--threads=1"];
const ref = [...flags, "-C", "x86-64"];
const read = (p: string) => readFileSync(resolve(work, p), "utf8");
console.log("Scratch", work);

function run(cmd: string[], cwd = here) {
  const proc = Bun.spawnSync(["timeout", "110s", ...cmd], {
    cwd, stdout: "inherit", stderr: "inherit",
    env: { ...process.env, OPENBLAS_NUM_THREADS: "1", OMP_NUM_THREADS: "1" },
  });
  if (!proc.success) throw Error("Failed or timed out: " + cmd.join(" "));
}

function screen(warm: boolean) {
  const yard = process.env.YARD ?? homedir() + "/src/crutcher/verne-yardstick/corrected";
  const tree = process.env.RC1_SRC ?? "/opt/src/julia-1.14.0-rc1";
  const lib = resolve(julia(), "../../share/julia/stdlib/v1.14");
  run(["bun", "census.ts", yard, tree, lib, work]);
  run([julia(), ...ref, "scalar.jl", work, "ref"]);
  run([julia(), ...flags, "scalar.jl", work, "native"]);
  const rows = (name: string) => read(name + ".tsv").trimEnd().split("\n");
  const lines = rows("ref"), native = rows("native");
  if (lines.length !== native.length) throw Error("Different profile samples");
  const bools = lines.filter(l => ["true", "false"].includes(l.split("\t")[3]));
  console.log("Extracted", lines.length, "Boolean", bools.length);
  for (const group of ["outside","base","stdlib","test"])
    console.log(group, "Boolean lines", bools.filter(l => l.startsWith(group+"\t")).length);
  console.log("Differences", lines.filter((l,i) => l !== native[i]));
  console.log("Extraction errors", lines.filter(l => l.split("\t")[3].startsWith("error:")));
  run([julia(), ...ref, "observe.jl", work, resolve(def,"tools/toy.jl")]);
  const counts: Record<string, number> = {};
  for (const row of rows("watch")) {
    const [group,file,line,tries,calls,changes,status] = row.split("\t");
    const kind = status !== "agree" ? status : +changes ? "changed" : +calls ? "equal" : "absent";
    if (status !== "agree") console.log(group, file, line, tries, calls, status);
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  console.log("Interpreter", counts);
  if (counts["Stop cap"]) {
    run([julia(), ...ref, "observe.jl", work, resolve(def,"tools/toy.jl"), "retry"]);
    console.log("Separate retry", rows("retry"));
  }
  // Fail if even one of the thirteen proof inputs differs from the screen.
  const panel = readFileSync(resolve(here,"outside.jl"), "utf8").split("\n").filter(l => l.startsWith("t"));
  const outside = bools.filter(l => l.startsWith("outside\t"));
  if (panel.length !== outside.length) throw Error("Outside selection changed");
  for (const [i,line] of outside.entries()) {
    const [,file,num,,,raw] = line.split("\t");
    const expr = raw.split("#")[0].trim().replace(/^println\((.*)\)$/, "$1");
    const [body,id] = panel[i].split("#").map(s => s.trim());
    if (id !== file.replace(".in","") + ":" + num || body.split(" = ")[1] !== expr)
      throw Error("Check expression " + id);
  }
  verify("Outside", warm);
}

function controls() {
  for (const opt of [ref, flags]) {
    for (const file of ["cosc", "dense", "store", "gram", "conjugate", "pair"])
      run([julia(), ...opt, "--compiled-modules=existing", file + ".jl"]);
    run([julia(), ...opt, "--compiled-modules=existing", "grid.jl", resolve(work,opt===ref?"grid-ref":"grid-native")]);
  }
  console.log("Grid output identical", read("grid-ref") === read("grid-native"));
  const tree = process.env.RC1_SRC ?? "/opt/src/julia-1.14.0-rc1";
  for (const opt of [ref,flags])
    run([julia(), ...opt, "maxima.jl", tree, work, opt===ref ? "ref" : "native"]);
  for (const f of ["cosc","sinpi","cospi"]) for (const t of ["Float32","Float64"]) {
    const prefix = resolve(work, f+"-"+t+"-");
    if (!readFileSync(prefix+"ref").equals(readFileSync(prefix+"native"))) throw Error("Grid inputs changed");
  }
}

function prove(warm: boolean) {
  for (const opt of [ref, flags]) {
    run([julia(), ...opt, "witness.jl"]);
    run([julia(), ...opt, "-L", "cases.jl", "-e", 'println("power test ",t001())']);
    run([julia(), ...opt, "--compiled-modules=existing", "family.jl"]);
  }
  verify("Cases", warm);
}

function verify(group: "Outside" | "Cases", warm: boolean) {
  const tests = group === "Outside" ? ["Outside"] : ["Power","Policy","Complex"];
  const src = resolve(work, "src"), batch = resolve(work,"batch"), base = resolve(work,"definition");
  for (const root of [work, batch, base]) mkdirSync(resolve(root, "src"), {recursive:true});
  cpSync(resolve(def,"src"), resolve(base,"src"), {recursive:true});
  cpSync(resolve(here,"../src/Fork.antt"), resolve(src,"Fork.antt"));
  const modules = ["Fork","Pattern",...tests];
  for (const name of modules.slice(1))
    cpSync(resolve(here,name+".antt"), resolve(src,name+".antt"));
  writeFileSync(resolve(src,"Lib.antt"), modules.map(m => "pub mod "+m+"\n").join(""));
  writeFileSync(resolve(base,"antt-project.json"), project("julia"));
  writeFileSync(resolve(batch,"antt-project.json"), project("batch",{julia:base}));
  writeFileSync(resolve(work,"antt-project.json"), project("own",{julia:base,batch}));
  run([julia(), ...ref, resolve(def,"tools/export.jl"), "--batch", group.toLowerCase()+".jl", resolve(batch,"src")]);
  writeFileSync(resolve(batch,"src/Lib.antt"), "pub mod "+group+"Image\n");
  const image = read("batch/src/"+group+"Image.antt");
  const order = [...image.matchAll(/\(struct typeof⟨t(\d+)⟩ empty, .*-- (\d+) t\d+\(/g)];
  if (order.length !== (group === "Outside" ? 13 : 2) ||
      order.some((m,i) => +m[1] !== i+1 || +m[2] !== i) ||
      (group === "Cases" && !image.includes("typeof⟨accepts⟩ = named 221 empty")))
    throw Error("Recheck exported function numbers and call order");
  run([antt(), "check", ...(warm ? [] : ["--no-cache"]), "-j", "1", "--process-memory", "4GiB",
       "--step-limit", "165000000", "src"], work);
}

const mode = Bun.argv[2] ?? "proof";
if (mode === "screen" || mode === "screen-warm") screen(mode==="screen-warm");
else if (mode === "controls") controls();
else if (mode === "proof" || mode === "warm") prove(mode==="warm");
else throw Error("Use proof, screen, controls, warm or screen-warm");

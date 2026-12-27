// A method that no interpreter knows, as a compiled whole call with its proof.
// The older scripts do the work: flatten.ts writes the theorem about the call,
// emit.ts --call the Rattle function. Everything happens in a private copy.
//   bun alone.ts FILE.jl NAME TYPES SOURCE.jl:LINE       e.g. fresh.jl f Int fresh.jl:1
// FILE.jl holds a probe t001() that makes the call, so that the image has its code.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { exportBatch } from "../unknown-inputs/workflow";
import { here } from "./stage";

const [file, name, types, at] = process.argv.slice(2);
const work = process.env.EVAL_WORK, rattle = process.env.RATTLE;
if (!file || !name || !types || !at) throw Error("use bun alone.ts FILE.jl NAME TYPES SOURCE.jl:LINE");
if (!work || !rattle) throw Error("set EVAL_WORK to a scratch directory and RATTLE to Rattle's checkout");
const f = resolve(here, ".."), u = f + "/unknown-inputs", dir = mkdtempSync(resolve(work, "alone-"));
const copy = dir + "/unknown-inputs";
mkdirSync(copy);
for (const s of ["definition", "plain-rattle"]) symlinkSync(f + "/" + s, dir + "/" + s);
for (const s of readdirSync(u)) if (/\.(ts|sh)$/.test(s) || ["src", "base"].includes(s)) cpSync(u + "/" + s, copy + "/" + s, { recursive: true });
let begin = performance.now();
function step(label: string, cwd: string, command: string[]) {
  const p = Bun.spawnSync(command, { cwd, env: { ...process.env, TMPDIR: dir, EVAL_WORK: dir } });
  const out = p.stdout.toString() + p.stderr.toString();
  writeFileSync(dir + "/" + label + ".log", out);
  if (!p.success) {
    console.error(label, "stopped, see", dir + "\n" + (out.match(/^(error: )?(stops|unsupported|AnTT could not).*$/m)?.[0] ?? out.slice(-600)));
    process.exit(1);
  }
  console.log(label, ((performance.now() - begin) / 1000).toFixed(1), "s");
  begin = performance.now();
  return out;
}
step("setup", copy, ["bash", "antt.sh", "--version"]);
writeFileSync(copy + "/src/AloneImage.antt", exportBatch(dir, resolve(file)));
writeFileSync(copy + "/src/Lib.antt", readFileSync(copy + "/src/Lib.antt", "utf8") + "pub mod AloneImage\npub mod Alone\n");
console.log("export", ((performance.now() - begin) / 1000).toFixed(1), "s");
begin = performance.now();
const [source, line] = at.split(":"), select = ["--source", source!, "--line", line!, "--types", types, "--", name];
step("theorem", copy, ["bun", "flatten.ts", "--image", "AloneImage", "--dispatch", ...select, "Alone"]);
for (const l of readFileSync(copy + "/src/Alone.antt", "utf8").split("\n")) if (/^(plain|moves) f /.test(l)) console.log(l);
const made = step("compile", f + "/emit", ["bun", "emit.ts", "--call", copy + "/src/AloneImage.antt", "--proof", "Alone", ...select]);
if (!made.includes("Rattle verdict for AloneImage")) throw Error("no verdict, see " + dir);
const { JULIA = process.env.HOME + "/.local/opt/julia-1.14.0-rc1/bin/julia" } = process.env;
console.log(step("compare", here, [JULIA, "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64", "alone.jl",
  copy + "/binary/instant", resolve(file), name, types]).trim(), "in", basename(dir));

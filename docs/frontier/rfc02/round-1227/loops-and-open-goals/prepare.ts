// Recreate one row from the two frozen lots, stopping after path checking.
// Keep the image and the checkout of the generator in a fresh scratch project.
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const { EVAL_WORK, HOME } = process.env;
if (!EVAL_WORK) throw Error("Set EVAL_WORK to a scratch directory");
const root = resolve(import.meta.dir, "../../");
const base = root + "/unknown-inputs";
const julia = [process.env.JULIA || HOME + "/.local/opt/julia-1.14.0-rc1/bin/julia",
  "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];

function fresh(label: string) {
  const dir = mkdtempSync(resolve(EVAL_WORK!, label+"-"));
  symlinkSync(root + "/definition", dir + "/definition");
  return dir;
}

function run(where: string, cmd: string[]): string {
  const env = { ...process.env, EVAL_WORK: where, TMPDIR: where, EXPORT_PATHS: "1", TRACE: "1",
    RATTLE: process.env.RATTLE || HOME + "/src/crutcher/rattle", OPENBLAS_NUM_THREADS: "1" };
  const p = Bun.spawnSync(["timeout", "-k", "2", "110", ...cmd], { cwd: where, env });
  const out = p.stdout.toString();
  if (!p.success) throw Error([cmd.join(" "), p.exitCode, out.slice(-800), p.stderr.toString().slice(-1600)].join("\n"));
  return out.trim();
}

function paths(stage: string, name: string, file: string, types: string, line?: string) {
  console.log(stage);
  for (const f of readdirSync(base)) {
    if (f.endsWith(".ts") || ["src", "base", "antt.sh"].includes(f))
      cpSync(base + "/" + f, stage + "/" + f, { recursive: true });
  }
  run(stage, ["bash", "antt.sh", "--version"]);
  const output = run(stage, [...julia, root + "/definition/tools/export.jl", "--batch", "probe.jl", "src"]);
  const counts = output.match(/\b(\d+) calls, (\d+) throws,/);
  if (!counts || Number(counts[1]) + Number(counts[2]) !== 6 ||
      !/\b0 programs left out\b/.test(output) || !output.includes("Paths: depth ")) throw Error(output.slice(-600));
  appendFileSync(stage + "/src/Lib.antt", "pub mod ProbeImage\n");
  console.log(name, counts[0]);
  const selected = line ? ["--line", line] : [];
  console.log(run(stage, ["bun", "flatten.ts", "--image", "ProbeImage", "--dispatch", "--batch-tests",
    "--float-terms", "--source", file, ...selected, "--types", types, "--", name, "Candidate"]).slice(-300));
  return stage;
}

export function draw(lot: string, rank: string) {
  if (!["next-method", "blind-20"].includes(lot) || !/^\d+$/.test(rank)) throw Error("Expected lot and rank");
  const row = readFileSync(base + "/" + lot + "/lot.txt", "utf8").split("\n").find(s => s.startsWith(rank + "\t"));
  if (!row) throw Error("No such draw");
  const [, call, , at] = row.split("\t");
  const [file, line] = at!.split(":");
  const types = call!.slice(0, -1).split("(::")[1]!.replaceAll("::", "").replaceAll(", ", ",").replace(/\bInt64\b/g, "Int");
  const dir = fresh(lot);
  writeFileSync(dir + "/lot.txt", row + "\n");
  const probe = run(dir, [...julia, base + "/next-method/probes.jl", dir, dir + "/lot.txt"]);
  return paths(dir+"/"+rank, probe.split("\t")[1]!, file!, types, line);
}

// The file is trusted local Julia code. Run it only at the user's request.
// The six probes choose methods, never supply an answer to the checker.
export const inputs = ["typemin(Int64)", "-1", "0", "1", "2", "typemax(Int64)"];
export function fromFile(source: string, name: string) {
  const stage = fresh("file") + "/one";
  mkdirSync(stage);
  const probes = inputs
    .map((v,i) => "t00"+(i+1)+"() = "+name+"("+v+")").join("\n");
  writeFileSync(stage + "/probe.jl", source + "\n" + probes + "\n");
  return paths(stage, name, "probe.jl", "Int");
}

if (import.meta.main) draw(process.argv[2] ?? "blind-20", process.argv[3] ?? "15");

// Stage a throwaway project. All four exports and both observations are fresh.
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const own = import.meta.dir;
const definition = resolve(own, "../../definition");
const exporter = join(definition, "tools/export.jl");
const julia = (process.env.JULIAS ?? "/opt") + "/julia-1.14.0-rc1/bin/julia";
const antt = "antt";
const work = mkdtempSync(join(process.env.EVAL_WORK!, "binders-"));
const src = join(work, "src");
const kept = join(work, "kept");
console.log("Files in", work);
mkdirSync(kept);
cpSync(join(own, "src"), src, { recursive: true });
const config = JSON.parse(readFileSync(join(own, "antt-project.json"), "utf8"));
config.mounts.julia = definition;
writeFileSync(join(work, "antt-project.json"), JSON.stringify(config));

async function run(label: string, command: string[]): Promise<string> {
  const proc = Bun.spawn(["timeout", "-k", "2s", "110s", ...command], {
    cwd: work,
    env: { ...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1" },
    stdout: "pipe", stderr: "pipe",
  });
  const [exit, out, err] = await Promise.all([
    proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text(),
  ]);
  writeFileSync(join(work, label + ".log"), out + err);
  if (exit !== 0) throw new Error(label + " failed (" + exit + ")\n" + (err || out).slice(0, 1500));
  if (err && label !== "proof") console.error(err.trim().slice(0, 700));
  return (label === "proof" ? out + err : out).trim();
}

const rc = [julia, "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];
const sample = join(own, "variables.jl");

async function exportPair(count: number, jobs: [string, string[]][]) {
  // Join both children even if one fails.
  const results = await Promise.allSettled(jobs.map(([label, command]) => run(label, command)));
  for (const result of results) {
    if (result.status === "rejected") throw result.reason;
    const summary = result.value.split("\n")[0];
    console.log(summary);
    if (!summary.endsWith(", " + count + " calls, 0 throws, 0 programs left out")) {
      throw new Error("Incomplete export");
    }
  }
}

const alias = join(own, "alias/pick.jl");
const distinct = join(own, "distinct/pick.jl");
const left = join(work, "alias");
const right = join(work, "distinct");
mkdirSync(left);
mkdirSync(right);
await exportPair(2, [
  ["alias", [...rc, exporter, "--batch", alias, left]],
  ["distinct", [...rc, exporter, "--batch", distinct, right]],
]);
const one = join(left, "PickImage.antt");
const two = join(right, "PickImage.antt");
copyFileSync(one, join(src, "AliasImage.antt"));
copyFileSync(two, join(src, "DistinctImage.antt"));

// Check the single diagnostic difference. Both files reach AnTT verbatim.
const warning = "; the toy answers false, and rc1 answers true";
const a = readFileSync(one, "utf8");
const b = readFileSync(two, "utf8");
if (!b.includes(warning) || b.replace(warning, "") !== a) throw new Error("Different captures");
console.log("Only the second export warns that the toy answers false and rc1 answers true.");
for (const [name, input] of [["alias", alias], ["distinct", distinct]]) {
  for (const mode of ["yes", "min"]) {
    const tag = name + "-" + mode;
    console.log(await run(tag, [...rc, "--compile=" + mode, join(own, "twins.jl"), input, tag]));
  }
}

await exportPair(25, [
  ["stock", [...rc, exporter, "--batch", sample, src]],
  ["kept", [...rc, join(own, "keep.jl"), exporter, sample, kept]],
]);
copyFileSync(join(kept, "VariablesImage.antt"), join(src, "KeptImage.antt"));
const plans = await run("plans", [...rc, join(own, "plans.jl")]);
writeFileSync(join(src, "Plans.antt"), plans + "\n");
console.log(plans.split("\n").filter(s => s.includes(" = ")).join("\n"));
console.log(await run("consistency", [...rc, join(own, "equality.jl")]));

const rows = ["from std.Bool use Bool, true, false", "from std.List use List, [], ◌∷◌"];
for (const mode of ["compiled", "minimal"]) {
  const cmd = mode === "minimal" ? [...rc, "--compile=min"] : rc;
  const values = await run(mode, [...cmd, join(own, "run.jl")]);
  if (!/^[01]{25}$/.test(values)) throw new Error("Missing observations");
  console.log(mode, values);
  rows.push("abbrev pub " + mode + " : List Bool",
    mode + " = [ " + [...values].map(x => x === "1").join(", ") + " ]");
  console.log(await run("wire-" + mode, [...cmd, "--compiled-modules=existing",
    join(own, "wire.jl"), mode === "minimal" ? "min" : "yes"]));
}
writeFileSync(join(src, "Observations.antt"), rows.join("\n") + "\n");
// Isolate the effect of a single code_typed request before any calls.
for (const first of ["AA", "AB"]) {
  const answer = await run("tiny-" + first, [...rc, join(own, "tiny.jl"), first]);
  const expected = first === "AA" ? "(true, false, true, true)" : "(true, false, false, false)";
  if (answer !== expected) throw new Error(first + " returned " + answer);
  console.log("One request", first, answer);
}
for (const action of ["call", "inspect", "precompile", "min"]) {
  for (const first of ["AA", "AB"]) {
    const cmd = action === "min" ? [...rc, "--compile=min"] : rc;
    console.log(await run(action + first, [...cmd, join(own, "history.jl"), first, action]));
  }
}
const result = await run("proof", [antt, "check", "-j", "2", "--process-memory", "4GiB", "--no-cache", "src"]);
if (result.includes("warning:")) throw new Error(result);
console.log(result.split("\n").at(-1));
console.log("Checked in Score.antt against 25 returns");
console.log("                    compiled    --compile=min");
console.log("stock                     18               13");
console.log("kept variables            18               25");

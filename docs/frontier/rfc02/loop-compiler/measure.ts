// Optional, after proof checking. Keep new measurements with the
// checked output. Leave the published samples and checkout untouched.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

export function measure(project: string, verified = false) {
  const here = import.meta.dir;
  const root = resolve(here, "../../../..");
  const julia = process.env.JULIA ?? "julia";
  const tables = (file: string) => readFileSync(join(project, file), "utf8")
    .trimEnd().split("\n").slice(1).map(line => line.split("\t"));
  function run(command: string[], output?: string) {
    const t = performance.now();
    const result = Bun.spawnSync(command, {
      cwd: root,
      env: { ...process.env, OPENBLAS_NUM_THREADS: "1", LOOP_PROJECT: project },
      stdout: output ? "pipe" : "inherit", stderr: "inherit",
    });
    if (!result.success) throw Error("Failed: " + command.join(" "));
    if (output) {
      writeFileSync(join(project, output), result.stdout!.toString());
      console.log(output, ((performance.now() - t) / 1000).toFixed(1) + " s");
    }
  }

  run(["bun", "test", join(here, "native/compile.test.ts")]);
  for (const mode of ["default", "min"]) {
    run(["tools/shell/probe.sh", "--mem", "1G", julia, "-O1", "--startup-file=no", "--threads=1",
      ...(mode === "min" ? ["--compile=min"] : []), join(here, "julia/measure.jl"), mode], mode + ".tsv");
  }
  const bench = ["bun", join(here, "bench/run.ts"), ...(verified ? ["--verified"] : [])];
  run([...bench, "--check"], "pauses.tsv");
  const pauses = tables("pauses.tsv");
  const total = (j: number) => pauses.reduce((sum, row) => sum + Number(row[j]), 0);
  console.log(total(5), "schedules,", total(6), "comparisons");
  run([...bench, "--time"], "time.tsv");

  const timing = tables("time.tsv");
  const normal = tables("default.tsv");
  const min = tables("min.tsv");
  if (!timing.length || timing.length !== normal.length || timing.length !== min.length)
    throw Error("Different workloads");
  const joined = ["name\tbackedges\tverne_ns\tcompiled_ns\tjulia_ns\tmin_ns"];
  for (const [i, row] of timing.entries()) {
    const a = normal[i]!, b = min[i]!;
    const key = (cells: string[]) => cells.slice(0, 4).join("\t");
    if (key(a) !== key(row) || key(b) !== key(row)) throw Error("Different results for " + row[0]);
    joined.push([row[0], row[3], row[9], row[15], a[9], b[9]].join("\t"));
  }
  writeFileSync(join(project, "medians.tsv"), joined.join("\n") + "\n");
  console.log(joined.join("\n"));
}

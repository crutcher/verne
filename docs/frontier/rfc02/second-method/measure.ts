// The runner checks all budgets before printing any samples. Compare
// the tag and bits of every completed result against Julia separately.
import { resolve } from "node:path";
import { edges, pack } from "./build";
import { here, write } from "./stage";

const julia = process.env.JULIA || process.env.HOME + "/.local/opt/julia-1.14.0-rc1/bin/julia";
function output(cmd: string[]) {
  const run = Bun.spawnSync(cmd, { cwd: here });
  if (!run.success) throw Error(cmd[0] + " failed " + run.stderr.toString().slice(0,500));
  return run.stdout.toString().trimEnd().split("\n");
}
const median = (ns: number[]) => ns.toSorted((a,b) => a-b)[Math.floor(ns.length/2)]!;

export function measure(job: ReturnType<typeof pack>) {
  const src = resolve(here, "../../../..", "bazel-bin", job.path, job.crate);
  const rows = output([src]);
  const reference = output([julia, "-O1", "--startup-file=no", "--threads=1",
    "edges.jl", job.name, ...edges.map(String)]);
  if (reference.length !== edges.length ** 2 || reference.some((v,i) => v !== rows[i]))
    throw Error(job.name + " differs from rc1");
  console.log(job.name, reference.length, "rc1 matches, all budgets and hits passed");
  const data = rows.slice(reference.length);
  write(job.work + "/measurements", rows.join("\n") + "\n");
  if (data.length !== 32) throw Error("expected 16 pairs");
  const fast: number[] = [], slow: number[] = [];
  for (const [i,line] of data.entries()) {
    const [label, mode, count, ns] = line.split(" ");
    if (label !== "batch" || Number(mode) !== Number([0,3].includes(i%4)) || !(Number(count)>0 && Number(ns)>0))
      throw Error("malformed batch " + line);
    if (i >= 2) (mode === "1" ? fast : slow).push(Number(ns)/Number(count));
  }
  const savings = slow.map((s,i) => s-fast[i]!);
  console.log(job.name, "median ns per call, single, jump, paired saving",
    ...[slow, fast, savings].map(xs => median(xs).toFixed(2)),
    "faster in", savings.filter(n => n>0).length, "of", savings.length);
}

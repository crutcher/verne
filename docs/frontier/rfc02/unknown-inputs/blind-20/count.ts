// Run once per row, in a new project. Only a checked Whole.whole scores.
// Use the same selector, six probes and witness constructor as next-method.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const here = import.meta.dir, u = resolve(here, ".."), previous = u + "/next-method";
const definition = resolve(u, "../definition");
const old = process.argv[2] === "--old";
if (process.argv.length > (old ? 3 : 2)) throw Error("usage: bun count.ts [--old]");
const list = (old ? previous : here) + "/lot.txt";
const read = (p: string) => readFileSync(p, "utf8");
const rows = read(list).trim().split("\n").slice(1);
const work = process.env.EVAL_WORK;
if (!work) throw Error("Set EVAL_WORK to an existing scratch directory");
const dir = mkdtempSync(resolve(work, old ? "old-" : "blind-"));
console.log(dir);
const julia = [process.env.JULIA || process.env.HOME + "/.local/opt/julia-1.14.0-rc1/bin/julia",
  "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];
const antt = process.env.ANTT || process.env.HOME + "/.local/share/rattle-toolchains/3237c149/antt";
function setup(cmd: string[]) {
  const p = Bun.spawnSync(cmd, { cwd: dir, env: { ...process.env, TMPDIR: dir, EVAL_WORK: dir } });
  if (!p.success) throw Error(p.stderr.toString());
  return p.stdout.toString().trim();
}
const rattle = process.env.RATTLE || resolve(setup(["git", "-C", u, "rev-parse", "--path-format=absolute", "--git-common-dir"]), "../../rattle");
mkdirSync(dir + "/project");
symlinkSync(definition, dir + "/definition");
cpSync(u + "/antt.sh", dir + "/project/antt.sh");
setup(["env", "RATTLE=" + rattle, "bash", "project/antt.sh", "--version"]);
const names = new Map(setup([...julia, previous + "/probes.jl", dir, list]).split("\n")
  .map(s => s.split("\t") as [string, string]));
if (rows.length !== 20 || names.size !== rows.length) throw Error("incomplete lot");

type Row = { rank: string; call: string; why: string; seconds: string; cuts: number };
async function test(row: string): Promise<Row> {
  const [rank, call, , at] = row.split("\t") as [string, string, string, string];
  const name = names.get(rank)!;
  const [file, line] = at.split(":");
  const types = call.slice(0, -1).split("(::")[1]!.split(", ::").map(x =>
    x === "Int64" ? "Int" : x === "Vector{Int64}" ? "Vector{Int}" : x).join(",");
  const stage = dir + "/" + rank;
  for (const s of readdirSync(u)) if (s.endsWith(".ts") || ["src", "base"].includes(s))
    cpSync(u + "/" + s, stage + "/" + s, { recursive: true });
  cpSync(dir + "/project/antt-project.json", stage + "/antt-project.json");
  const start = performance.now();
  let cuts = 0;
  const elapsed = () => (performance.now() - start) / 1000;
  async function run(label: string, cmd: string[]) {
    const remaining = 600 - elapsed();
    if (remaining < .01) return "timeout during " + label;
    const child = Bun.spawn(["timeout", "-k", "2s", remaining.toFixed(2), ...cmd], {
      cwd: stage, stdout: "pipe", stderr: "pipe",
      env: { ...process.env, TMPDIR: stage, EVAL_WORK: stage, EXPORT_PATHS: "1", TRACE: "1" },
    });
    const [status, out, err] = await Promise.all([child.exited, child.stdout.text(), child.stderr.text()]);
    writeFileSync(stage + "/" + label + ".log", [cmd.join(" "), status, elapsed(), out, err].join("\n"));
    if (label === "flatten") cuts = (err.match(/^float /gm) ?? []).length;
    if (status === 124 || (status === 137 && elapsed() >= 600) || elapsed() > 600) return "timeout during " + label;
    if (status !== 0) {
      const log = (err + out).trim();
      const reason = log.match(/^error: stops: (.+)/m)?.[1] ?? log.match(/^error: (?:stops: )?(.+)/m)?.[1] ??
        log.split("\n").find(l => l && !l.includes("warning:")) ?? "exit " + status;
      return label + ": " + reason.replace(/\s+/g, " ").slice(0, 240);
    }
    if (label === "export") {
      const counts = out.match(/\b(\d+) calls, (\d+) throws,/);
      if (!counts || Number(counts[1]) + Number(counts[2]) !== 6 || !/\b0 programs left out\b/.test(out))
        return "export: " + (out.split("\n").find(l => /t\d+:/.test(l))?.trim() || "incomplete probes");
      if (!out.includes("Paths: depth ")) throw Error("path search did not run");
    }
    return "";
  }
  let why = await run("export", [...julia, definition + "/tools/export.jl", "--batch", "probe.jl", "src"]);
  if (!why) {
    const lib = stage + "/src/Lib.antt";
    writeFileSync(lib, read(lib) + "pub mod ProbeImage\n");
    why = await run("flatten", ["bun", "flatten.ts", "--image", "ProbeImage", "--dispatch", "--batch-tests",
      "--float-terms", "--source", file!, "--line", line!, "--types", types, "--", name, "Candidate"]);
  }
  if (!why) why = await run("witness", ["bun", previous + "/whole.ts"]);
  if (!why) {
    if (!/^pub whole : /m.test(read(stage + "/src/Whole.antt"))) throw Error("missing whole theorem");
    why = await run("whole", [antt, "check", "-j", "2", "--process-memory", "4GiB", "src/Whole.antt"]);
  }
  const seconds = elapsed().toFixed(2);
  console.log(rank, call, seconds, why.slice(0, 120) || "whole");
  const result = { rank, call, why, seconds, cuts };
  writeFileSync(stage + "/result.json", JSON.stringify(result, null, 2));
  return result;
}

const results: Row[] = [];
let index = 0;
async function worker() {
  while (index < rows.length) {
    const i = index++;
    results[i] = await test(rows[i]!);
  }
}
await Promise.all([worker(), worker()]);
const lines = ["Rank\tCall\tTheorem\tSeconds\tFloat cuts\tFirst stop"];
for (const r of results)
  lines.push([r.rank, r.call, r.why ? "no" : "yes", r.seconds, r.cuts, r.why || "-"].join("\t"));
writeFileSync(dir + "/results.tsv", lines.join("\n") + "\n");
console.log(dir + "/results.tsv", results.filter(r => !r.why).length, "of", results.length);

// The immediate baseline for these repairs is the previous repaired
// pass. Include its initial blind results separately for context.
if (old) {
  const baseline = (pass: string) => read(previous + "/" + pass + ".tsv").trim().split("\n").slice(1)
    .map(line => line.split("\t"));
  const first = baseline("before"), before = baseline("after");
  const comparison = ["Rank\tCall\tInitial blind\tBefore\tAfter\tSeconds\tFloat cuts\tStop before\tStop after"];
  for (const [n, r] of results.entries()) {
    const a = first[n]!, b = before[n]!;
    if ([a, b].some(x => x[0] !== r.rank || x[1] !== r.call)) throw Error("baseline row mismatch");
    comparison.push([r.rank, r.call, a[2], b[2], r.why ? "no" : "yes", r.seconds, r.cuts, b[5], r.why || "-"].join("\t"));
  }
  writeFileSync(dir + "/comparison.tsv", comparison.join("\n") + "\n");
}

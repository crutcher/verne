// One fresh image per call. A proof check, code generation and the
// Rattle verdict share the remaining time after export. Nothing is installed.
import { cpSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync, symlinkSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const here = import.meta.dir, u = resolve(here, ".."), f = resolve(u, "..");
const read = (p: string) => readFileSync(p, "utf8");
const julia = [process.env.JULIA || process.env.HOME + "/.local/opt/julia-1.14.0-rc1/bin/julia",
  "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];
const antt = process.env.ANTT || process.env.HOME + "/.local/share/rattle-toolchains/3237c149/antt";
const work = process.env.EVAL_WORK;
if (!work) throw Error("Set EVAL_WORK to a scratch directory");
const dir = mkdtempSync(resolve(work, "next-"));
console.log(dir);
function setup(cwd: string, command: string[]) {
  const p = Bun.spawnSync(command, { cwd, env: { ...process.env, TMPDIR: dir, EVAL_WORK: dir } });
  if (!p.success) throw Error(p.stderr.toString());
  return p.stdout.toString().trim();
}
const rattle = process.env.RATTLE || resolve(setup(u, ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"]), "../../rattle");
const project = dir + "/project";
mkdirSync(project);
symlinkSync(f + "/definition", dir + "/definition");
cpSync(u + "/antt.sh", project + "/antt.sh");
setup(project, ["env", "RATTLE=" + rattle, "bash", "antt.sh", "--version"]);
const lot = read(here + "/lot.txt").trim().split("\n").slice(1);

type Result = {rank: string; call: string; why: string; code: string; times: number[]};
function summary(out: string) {
  const rows: Result[] = lot.map(s => JSON.parse(read(out + "/" + s.split("\t")[0] + "/result.json")));
  const lines = ["Rank\tCall\tTheorem\tCode\tSeconds\tTheorem stop\tCode stop"];
  for (const r of rows) {
    const seconds = r.times.reduce((a,b) => a + b, 0).toFixed(2);
    lines.push([r.rank, r.call, r.why ? "no" : "yes", r.code ? "no" : "yes", seconds, r.why || "-", r.code || "-"].join("\t"));
  }
  writeFileSync(out + "/results.tsv", lines.join("\n") + "\n");
  console.log(out + "/results.tsv", rows.filter(r => !r.why).length, "theorems,", rows.filter(r => !r.code).length, "compiled");
}

async function test(root: string, row: string, name: string, after: boolean) {
  const [rank, call, , at] = row.split("\t") as [string, string, string, string];
  const types = call.slice(0, -1).split("(::")[1]!.split(", ::").map(x =>
    x === "Int64" ? "Int" : x === "Vector{Int64}" ? "Vector{Int}" : x).join(",");
  const [file, line] = at.split(":");
  const select = ["--source", file!, "--line", line!, "--types", types, "--", name];
  const stage = root + "/" + rank;
  for (const s of readdirSync(u)) if (s.endsWith(".ts") || ["src","base"].includes(s))
    cpSync(u + "/" + s, stage + "/" + s, { recursive: true });
  cpSync(project + "/antt-project.json", stage + "/antt-project.json");
  const start = performance.now();
  const times: number[] = [];
  async function run(label: string, cwd: string, cmd: string[]) {
    const begin = performance.now();
    const seconds = 600 - (begin - start) / 1000;
    if (seconds < .01) return {ok: false, log: "", reason: "timeout"};
    const child = Bun.spawn(["timeout", "-k", "2s", seconds.toFixed(2), ...cmd], {
      cwd, env: { ...process.env, TMPDIR: stage, EVAL_WORK: stage, RATTLE: rattle, TRACE: "" },
      stdout: "pipe", stderr: "pipe",
    });
    const [status, out, err] = await Promise.all([child.exited, child.stdout.text(), child.stderr.text()]);
    const time = (performance.now() - begin) / 1000;
    times.push(time);
    writeFileSync(stage + "/" + label + ".log", [cmd.join(" "), status, time, out, err].join("\n"));
    const log = (err + out).trim();
    const detail = log.split("\n").find(s => s && !s.includes("warning:")) ?? "exit " + status;
    return { ok: status === 0, log, reason: status === 124 ? "timeout" : detail.replace(/\s+/g, " ").slice(0, 240) };
  }
  let why = "", code = "";
  // An unqualified extra name is the original CLI. A qualified name
  // could silently request a different overload in the installed table.
  if (!after) {
    const c = await run("emit", f + "/emit", ["bun", "emit.ts", "--check", "--", name]);
    if (c.ok || !c.reason.includes("expected one method in Main, got 0"))
      throw Error("installed compiler changed, inspect selection for " + call);
    code = c.reason;
  }
  const x = await run("export", stage, [...julia, f + "/definition/tools/export.jl", "--batch", "probe.jl", "src"]);
  if (!x.ok) why = "export: " + x.reason;
  else if (!/\b0 programs left out\b/.test(x.log))
    why = "export: " + (x.log.split("\n").find(l => /t\d+:/.test(l))?.trim() || "incomplete export");
  else {
    const counts = x.log.match(/\b(\d+) calls, (\d+) throws,/);
    if (!counts || Number(counts[1]) + Number(counts[2]) !== 6) why = "export: expected six observations";
  }
  const emit = ["bun", "emit.ts", "--call", stage + "/src/ProbeImage.antt"];
  if (after) {
    const c = await run("select", f + "/emit", [...emit, "--select-only", ...select]);
    if (!c.ok) code = why || c.reason;
  }
  if (!why) {
    const lib = stage + "/src/Lib.antt";
    writeFileSync(lib, read(lib) + "pub mod ProbeImage\n");
    const flags = after ? ["--dispatch", "--batch-tests"] : [];
    const t = await run("flatten", stage, ["bun", "flatten.ts", "--image", "ProbeImage", ...flags, ...select, "Candidate"]);
    if (!t.ok) why = t.reason;
    else {
      const p = await run("witness", stage, ["bun", here + "/whole.ts"]);
      if (!p.ok) why = p.log.match(/needs a fuel bound at .*/)?.[0] || "cannot construct a total result";
      else {
        const proof = await run("whole", stage, [antt, "check", "-j", "2", "--process-memory", "4GiB", "src/Whole.antt"]);
        if (!proof.ok) why = "whole: " + proof.reason;
      }
    }
  }
  if (after && !code) {
    if (why) code = "needs a whole equation";
    else {
      const c = await run("emit", f + "/emit", [...emit, "--proof", "Candidate", ...select]);
      if (!c.ok) code = c.reason;
      else {
        if (!c.log.includes("Rattle verdict for ProbeImage event")) throw Error("missing verdict");
        const compare = await run("compare", stage, [...julia, here + "/check.jl", stage + "/binary/instant", name, types]);
        if (!compare.ok) code = "comparison: " + compare.reason;
      }
    }
  }
  const result: Result = {rank, call, why, code, times};
  writeFileSync(stage + "/result.json", JSON.stringify(result, null, 2));
  console.log(rank, call, times.reduce((a,b) => a + b,0).toFixed(2), why.slice(0,100) || "whole", "|", code.slice(0,90) || "compiled");
}

async function measure(pass: string) {
  const root = dir + "/" + pass;
  mkdirSync(root);
  const names = new Map(setup(here, [...julia, "probes.jl", root]).split("\n").map(s => s.split("\t") as [string,string]));
  if (lot.length !== 20 || names.size !== lot.length) throw Error("incomplete draw");
  const queue = [...lot];
  async function worker() {
    while (queue.length) {
      const row = queue.shift()!;
      await test(root, row, names.get(row.split("\t")[0]!)!, pass === "after");
    }
  }
  await Promise.all([worker(), worker()]);
  summary(root);
}
const pass = process.argv[2];
if (pass === "--before" || pass === "--after") await measure(pass.slice(2));
else if (!pass) {
  await measure("before");
  await measure("after");
} else throw Error("use --before, --after or no arguments for both");

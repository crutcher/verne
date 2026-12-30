// Prove the gate, build it with the compiled loops, and run it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { certificate } from "../verified/certificate";
import { antt, build, checked, env, folder, root, run, workspace } from "../verified/workspace";

const here = import.meta.dir;
const pkg = folder + "/reuse";
const julia = process.env.JULIA ?? "julia";
const repo = workspace();
if (existsSync(resolve(repo, certificate))) throw Error("Local package shadows generated certificate");
const log = run(root, ["bun", resolve(here, "../run.ts"), "--verified", "--cold"], true);
const project = /^Project and Rattle output in (.+)$/m.exec(log)?.[1];
if (!project) throw Error("Missing proof project");
run(root, ["bun", resolve(here, "generate.ts"), project, "--contracts"]);
run(project, [antt, "check", "--no-cache", "-j", "1", "--process-memory", "7GiB", "--step-limit", "400000000",
  "--no-advice", "src/Extension.antt"]);

// Other definitions, supplied as bytes. Demand either a checked slot or
// specifically a rejected ticket. A parse failure cannot count.
const lines = ["f(x::Bool)=123\n", "f(x::Int64)=87\n", "(-)(x::Int64,y::Int64)=1\n"];
const paths = lines.map((line, i) => {
  const p = resolve(project, "change" + i + ".jl");
  writeFileSync(p, line);
  return p;
});
const original = resolve(project, "src/Extension.antt");
const save = readFileSync(original);
try {
  for (const [age, edits, accept] of [[1, [0], true], [1, [0, 1], true], [2, [0, 1], false], [1, [2], false]] as const) {
    const r = Bun.spawnSync(["bun", resolve(here, "extend.ts"), project, String(age), ...edits.map(j => paths[j]!)],
      { cwd: root, env, stdout: "pipe", stderr: "pipe" });
    const error = r.stderr.toString();
    if (accept ? !r.success : r.exitCode !== 1 || !error.includes("TypeMismatch: in `ticket`"))
      throw Error(r.stdout.toString() + error);
    console.log("extension", edits.join("+"), "age", age, accept ? "certified" : "ticket rejected");
  }
} finally { writeFileSync(original, save); }

const cli = "crates/verne/cli/verne";
build(repo, project, ["//" + certificate, "//" + pkg + "/demo:reuse_demo", "//" + cli], 2);
checked(repo, pkg + "/demo", "reuse_demo");

// What Julia prints, and where the pinned Verne stops.
const programs: [string, string, string, number][] = [
  ["reuse", "7 7 21 99", "7 7", 1584], ["world", "7 7 7 99 7 99", "7 7", 2500],
];
for (const [name, want, prefix, refusal] of programs) {
  for (const verne of [false, true]) {
    const cmd = verne ? [resolve(repo, "bazel-bin", cli, "verne")] : [julia, "-O1", "--startup-file=no", "--threads=1"];
    const r = Bun.spawnSync([resolve(root, "tools/shell/probe.sh"), "--mem", "1G", ...cmd,
      resolve(here, "program", name + ".jl")], { cwd: root, env: { ...env, OPENBLAS_NUM_THREADS: "1" } });
    const out = r.stdout.toString().trim().split("\n").join(" ");
    const err = r.stderr.toString();
    if (out !== (verne ? prefix : want) || (verne ? r.success || !err.includes("[R" + refusal + "]") : !r.success))
      throw Error(name + ": " + out + "\n" + err);
    console.log(name, verne ? "Verne" : "Julia", out, verne ? "R" + refusal : "");
  }
}

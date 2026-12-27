// Runs programs on Julia 1.14.0-rc1 and compares each with the output saved beside it: NAME.out for
// NAME.jl. The saved form is the one of tests/conformance/regenerate.sh: the status line (`ok`, or
// the error), the lowering warnings, then stdout. Runtime warnings go to stderr and are not kept.
//
//   JULIA=/path/to/julia bun run.ts [--record] DIR...
//
// A .jl file with no .out beside it is a file that another program includes; it isn't run alone.
// --record DIR writes the .out of each .out that exists and of each .jl given by name.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const julia = process.env.JULIA ?? "julia";
const flags = ["-O1", "--startup-file=no", "--threads=1"];
const args = Bun.argv.slice(2);
const record = args[0] === "--record";
if (record) args.shift();
if (!args.length) throw Error("Name a directory or a program");

const version = Bun.spawnSync([julia, ...flags, "-e", "print(VERSION)"]).stdout.toString();
if (version !== "1.14.0-rc1") throw Error(`Julia 1.14.0-rc1 is wanted, and JULIA is ${version}`);

const files = args.flatMap((a) => a.endsWith(".jl") ? [resolve(a)] :
  readdirSync(a).filter((f) => f.endsWith(".out")).sort().map((f) => resolve(a, f.slice(0, -4) + ".jl")));

let differ = 0;
for (const file of files) {
  const dir = dirname(file);
  const r = Bun.spawnSync(["timeout", "90", julia, ...flags, file], {
    cwd: dir, stdout: "pipe", stderr: "pipe",
    env: { ...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1" },
  });
  const err = r.stderr.toString(), out = r.stdout.toString();
  if (r.exitCode !== 0 && r.exitCode !== 1) throw Error(`${file}: exit ${r.exitCode}`);
  const status = r.exitCode === 0 ? "ok" : err.match(/^ERROR: (?:LoadError: )?(.+)$/m)?.[1];
  if (!status) throw Error(`${file}: no status in ${err.slice(0, 500)}`);
  const warnings = err.match(/^(?:┌ Warning: |└ @ ).*$/gm) ?? [];
  const text = ([status, ...warnings, ""].join("\n") + out).replaceAll(dir + "/", "").replaceAll(dir, ".");
  const saved = join(file.slice(0, -3) + ".out");
  if (record) writeFileSync(saved, text);
  else if (!existsSync(saved) || readFileSync(saved, "utf8") !== text) {
    differ++;
    console.log(`differs: ${file}\n${text}`);
  }
}
console.log(`${files.length} programs, ${record ? "recorded" : `${differ} differ`}`);
if (differ) process.exitCode = 1;

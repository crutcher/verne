// Run from the repository root. Keep stdout on a regular file for Julia's IOStream path.
import { closeSync, mkdirSync, openSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";

const work = process.env.EVAL_WORK;
if (!work || !process.env.BASE_SRC) throw Error("Set EVAL_WORK and BASE_SRC as described in README.md.");
mkdirSync(work, { recursive: true });
process.env.VERNE ??= "bazel-bin/crates/verne/cli/verne/verne";
console.log("Verne", realpathSync(process.env.VERNE));
console.log("Base", realpathSync(process.env.BASE_SRC));
console.log("CPU ms per stage and RSS in KiB. Median of five trials.");
await import("./growth");
await import("./startup");

const out = join(work, "questions.out");
const fd = openSync(out, "w");
const result = Bun.spawnSync([process.env.JULIA ?? "julia", "-O1", "--startup-file=no", "--threads=1",
  join(import.meta.dir, "questions.jl")], { stdout: fd, stderr: "inherit" });
closeSync(fd);
const summary = readFileSync(out, "utf8");
if (result.exitCode !== 0 || !summary.includes("\nx\n")) throw Error("Check the rc1 trace.");
process.stdout.write(summary);

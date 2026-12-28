// Run the programs in both release candidates, then prove their endings on images made by Julia.
//   EVAL_WORK=DIR JULIA=RC1 JULIA_RC2=RC2 bun docs/frontier/rfc02/waiting/run.ts [--warm]
// Without JULIA_RC2 only the first is asked. `--warm` trusts AnTT's cache.
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { antt, julia, project } from "../evaluator/find";

const here = import.meta.dir, frontier = resolve(here, ".."), definition = frontier + "/definition";
if (!process.env.EVAL_WORK) throw Error("Set EVAL_WORK to a scratch directory");
const work = mkdtempSync(resolve(process.env.EVAL_WORK) + "/waiting-"), src = work + "/src";
const program = here + "/import.jl", line = frontier + "/needs/programs/line.jl";
function run(args: string[], input = "") {
  const p = Bun.spawnSync(["timeout", "-k", "2s", "300s", ...args], {
    cwd: work, stdin: Buffer.from(input), stdout: "pipe", stderr: "pipe", env: { ...process.env, TMPDIR: work } });
  const out = p.stdout.toString(), err = p.stderr.toString();
  assert(p.success, args[0] + "\n" + (out + err).slice(-2400));
  return { out, err };
}

const flags = ["-O1", "--startup-file=no", "--threads=1"];
const conflict = "WARNING: import of Src64555.x into Dst64555 conflicts with an existing identifier; ignored.\n";
const unknown = "WARNING: Imported binding Src64555.late was undeclared at import time during import to Dst64555.\n";
const binaries = [julia(), ...(process.env.JULIA_RC2 ? [process.env.JULIA_RC2] : [])];
for (const binary of binaries) {
  if (!existsSync(binary)) throw Error("No Julia at " + binary);
  const ask = (file: string, call: string, input = "") => run([binary, ...flags, "-L", file, "-e", `println(${call})`], input);
  for (const f of ["t001", "t002", "t003", "t004"]) assert.deepEqual(ask(program, f + "()"), { out: "2\n", err: conflict });
  assert.deepEqual(ask(program, "observe(false)"), { out: "refused\n", err: unknown });
  assert.deepEqual(ask(program, "observe(true)"), { out: "42\n", err: unknown });
  assert.deepEqual(run([binary, ...flags, "-e", "s = Base.fdio(1, false); n = write(s, UInt8(65)); flush(s); println(n)"]), { out: "A1\n", err: "" });
  assert.deepEqual(ask(line, "t004()", "abc\n"), { out: "ready>3\n", err: "" });
  console.log(run([binary, "--version"]).out.trim() + ": the four imports, both flags, the byte count and the prompt as expected");
}

mkdirSync(src);
writeFileSync(work + "/antt-project.json", project("waiting", { julia: definition }));
// The definition is a library here, so it needs a project file of its own. Its check script writes the same one.
writeFileSync(definition + "/antt-project.json", project("julia"));
for (const file of [program, line])
  console.log(run([julia(), ...flags, definition + "/tools/export.jl", "--batch", file, src], "abc\n".repeat(32)).out.split("\n")[0]);
copyFileSync(here + "/Imports.antt", src + "/Imports.antt");
writeFileSync(src + "/Lib.antt", ["ImportImage", "LineImage", "Imports"].map(m => "pub mod " + m + "\n").join(""));
const check = run([antt(), "check", ...(process.argv.includes("--warm") ? [] : ["--no-cache"]), "-j", "2", "--process-memory", "4GiB", "src"]);
console.log((check.out + check.err).split("\n").filter(l => /Imports.antt:|library checked/.test(l)).join("\n"));

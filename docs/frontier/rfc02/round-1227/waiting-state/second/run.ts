// Observe Julia in fresh processes. Re-export the programs and check from source.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const here = import.meta.dir, frontier = resolve(here, "../../../");
const def = frontier + "/definition", exporter = def + "/tools/export.jl";
const work = mkdtempSync(process.env.EVAL_WORK + "/reply-"), src = work + "/src";
const program = here + "/import.jl", line = frontier + "/needs/programs/line.jl";
function run(args: string[], input = "") {
  const p = Bun.spawnSync(["timeout", "-k", "2s", "110s", ...args], { cwd: work, stdin: Buffer.from(input),
    stdout: "pipe", stderr: "pipe", env: { ...process.env, TMPDIR: work, OPENBLAS_NUM_THREADS: "1" } });
  const out = p.stdout.toString(), err = p.stderr.toString();
  assert(p.success, (out + err).slice(-1600));
  return { out, err };
}
const julia = (v: number) => [`${process.env.JULIAS ?? "/opt"}/julia-1.14.0-rc${v}/bin/julia`, "-O1", "--startup-file=no", "--threads=1"];
const ref = julia(1), cases = ["t001", "t002", "t003", "t004"];
const warning = "WARNING: import of Src64555.x into Dst64555 conflicts with an existing identifier; ignored.\n";
console.log(work);
run([...ref, "-e", 'using Test; include_string(Main, join(readlines(ARGS[1])[653:664], "\\n"))',
  "/opt/src/julia-1.14.0-rc1/test/worlds.jl"]);
console.log("The original test/worlds.jl block passed on rc1");
for (const v of [1, 2]) {
  for (const f of cases)
    assert.deepEqual(run([...julia(v), "-L", program, "-e", `println(${f}())`]), { out: "2\n", err: warning });
  console.log(`rc${v} returned 2 and wrote one warning in each of four separate processes`);
  for (const b of [false, true]) {
    assert.deepEqual(run([...julia(v), "-L", program, "-e", `println(observe(${b}))`]), { out: b ? "42\n" : "refused\n",
      err: "WARNING: Imported binding Src64555.late was undeclared at import time during import to Dst64555.\n" });
  }
  console.log(`rc${v} warned identically. One method was refused, the other returned 42.`);
}
const alone = run([...ref, exporter, "--alone", program]);
assert.equal(alone.out, cases.map(f => f + "\t\t\tanswers 2\n").join("") + "t005\t\t\tanswers false\n");
assert.equal(alone.err, warning.repeat(4));
console.log("Exporter reports four empty error streams while emitting the four warnings itself");
mkdirSync(src);
// Inherit the definition’s mounts. Keep the generated images in scratch space.
const config = JSON.parse(readFileSync(def + "/antt-project.json", "utf8"));
config.name = "second";
config.mounts.julia = def;
writeFileSync(work + "/antt-project.json", JSON.stringify(config));
writeFileSync(src + "/Lib.antt", "pub mod ImportImage\npub mod LineImage\npub mod Witness\n");
copyFileSync(here + "/Witness.antt", src + "/Witness.antt");
for (const file of [program, line]) {
  const batch = run([...ref, exporter, "--batch", file, src], "abc\n".repeat(32));
  console.log(batch.out.split("\n")[0]);
}
const check = run(["antt", "check",
  "-j", "1", "--process-memory", "4GiB", "--no-cache", "src"]);
console.log((check.out + check.err).split("\n").filter(s => /Witness.antt: |1 library checked/.test(s)).join("\n"));

// The real definition, a fresh cold-loader project and two Julia exports.
// All generated files go in one new directory outside the worktree.
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const here = import.meta.dir, { env } = process;
const work = mkdtempSync(resolve(env.EVAL_WORK ?? "/tmp", "writes-"));
const dir = resolve(here, "../../../"), def = dir + "/definition";
const src = work + "/src", program = resolve(here, "../second/import.jl");
const line = dir + "/needs/programs/line.jl";
const rattle = env.RATTLE ?? "/opt/rattle";
const antt = env.ANTT ?? "antt";
const check = ["check", ...(process.argv.includes("--warm") ? [] : ["--no-cache"]), "-j", "1", "--process-memory", "3GiB", "src"];
const read = (file: string) => readFileSync(file, "utf8");
function run(args: string[], input = "") {
    const p = Bun.spawnSync(["timeout", "-k", "2s", "108s", ...args], {
        cwd: work, stdin: Buffer.from(input), stdout: "pipe", stderr: "pipe",
        env: { ...env, ANTT: antt, RATTLE: rattle, TMPDIR: work, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1" }
    });
    const out = p.stdout.toString(), err = p.stderr.toString();
    assert(p.success, args[0] + "\n" + (out + err).slice(-2400));
    return { out, err };
}
function verify(command: string, name: string) {
    const { out, err } = run([command, ...check]);
    writeFileSync(work + "/" + name + ".log", out + err);
    console.log((out + err).split("\n").filter(l => /1 library checked|warning:|[1-9]\d* with holes/.test(l)).join("\n"));
}

console.log(work);
verify(def + "/check.sh", "definition");

// Class and touch letters are not a reliable inventory of host calls.
// Cross-check named outside rows against the source, then add the one builtin.
const rows = read(def + "/table.tsv").trimEnd().split("\n").slice(1).map(l => l.split("\t"));
const outside = [...read(def + "/src/Outside.antt").matchAll(/^outside N\.(\w+) /gm)].map(m => m[1]);
assert.deepEqual(outside.sort(), rows.filter(r => r[10] === "Outside").map(r => r[0]).sort());
assert(rows.some(r => r[0] === "_import" && r[10] === "Calls"));
console.log(`${outside.length + 1} direct requesters among ${rows.length} rows, plus the private event hook`);

const julia = (v: number) => [env["JULIA_RC" + v] ?? `${process.env.JULIAS ?? "/opt"}/julia-1.14.0-rc${v}/bin/julia`,
    "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];
const test = (env.JULIA_SRC ?? "/opt/src/julia-1.14.0-rc1") + "/test/worlds.jl";
run([...julia(1), "-e", 'using Test; include_string(Main, join(readlines(ARGS[1])[653:664], "\\n"))', test]);
const conflict = "WARNING: import of Src64555.x into Dst64555 conflicts with an existing identifier; ignored.\n";
const unknown = "WARNING: Imported binding Src64555.late was undeclared at import time during import to Dst64555.\n";
for (const v of [1, 2]) {
    const observe = (expr: string) => run([...julia(v), "-L", program, "-e", `println(${expr})`]);
    for (let i = 1; i <= 4; i++) assert.deepEqual(observe(`t00${i}()`), { out: "2\n", err: conflict });
    assert.deepEqual(observe("observe(false)"), { out: "refused\n", err: unknown });
    assert.deepEqual(observe("observe(true)"), { out: "42\n", err: unknown });
    assert.deepEqual(run([...julia(v), "-e", "s=Base.fdio(1,false); n=write(s,UInt8(65)); flush(s); println(n)"]),
        { out: "A1\n", err: "" });
    assert.deepEqual(run([...julia(v), "-L", line, "-e", "println(t004())"], "abc\n"), { out: "ready>3\n", err: "" });
    console.log(`rc${v} passed four conflicts, both flags, the byte count and the prompt`);
}

mkdirSync(src);
const config = JSON.parse(read(def + "/antt-project.json"));
config.name = "cold";
config.mounts.julia = def;
writeFileSync(work + "/antt-project.json", JSON.stringify(config));
const loader = ["Data", "Hooks", "Lower", "Loader", "Cuts"];
for (const name of loader) copyFileSync(dir + "/boot-load/" + name + ".antt", src + "/" + name + ".antt");
copyFileSync(here + "/Imports.antt", src + "/Imports.antt");
// Check both ways of answering a file request, and the evaluator’s host.
copyFileSync(dir + "/names/src/Caught.antt", src + "/Caught.antt");
copyFileSync(dir + "/evaluator/theorem/Claim.antt", src + "/Claim.antt");
for (const file of [program, line]) {
    const batch = run([...julia(1), def + "/tools/export.jl", "--batch", file, src], "abc\n".repeat(32));
    console.log(batch.out.split("\n")[0]);
}
writeFileSync(src + "/Lib.antt", [...loader, "ImportImage", "LineImage", "Imports", "Caught", "Claim"].map(m => "pub mod " + m + "\n").join(""));
verify(antt, "regressions");

// Build the checked binary, validate the batch counts and report process CPU.
// Run from any directory. Pass --raw to keep the batches on standard output.
import {resolve} from "node:path";

const root = resolve(import.meta.dir, "../../../..");
const bench = "docs/frontier/rfc02/speed/bench";
const build = Bun.spawnSync(["bazel", "build", "--jobs=1", "//" + bench + ":measure"],
    {cwd:root, stdout:"inherit", stderr:"inherit"});
if (!build.success) throw Error("The benchmark did not build");
const run = Bun.spawnSync([root + "/bazel-bin/" + bench + "/measure"],
    {cwd:root, stderr:"inherit"});
if (!run.success) throw Error("A check or the timer failed");
const tsv = run.stdout.toString();
const names = "getfield isa egal tuple bitcast typeassert and_int typeof getglobal apply_type".split(" ");
const compact = "small_isa small_egal small_tuple small_and_int".split(" ");
const expected = [...names, ...compact].map(x => "compiled\t" + x)
    .concat(["stackless\tegal", "stackless\tand_int"]);
const rows = new Map(expected.map(key => [key, [] as number[]]));
const [header, ...data] = tsv.trimEnd().split("\n");
if (header !== "engine\tprimitive\tbatch\tmoves\tcpu_ns") throw Error("Unexpected format");
for (const line of data) {
    const [engine, op, batch, moves, ns] = line.split("\t");
    const xs = rows.get(engine + "\t" + op);
    if (!xs || Number(batch) !== xs.length || Number(moves) !== 1_000_000 ||
        !(Number(ns) > 0) || !Number.isSafeInteger(Number(ns))) throw Error(line);
    xs.push(Number(ns) / Number(moves));
}
const summary = ["engine\tprimitive\tmin_ns\tmedian_ns\tmax_ns"];
for (const [key, xs] of rows) {
    if (xs.length !== 9) throw Error("Missing batches for " + key);
    xs.sort((a,b) => a-b);
    summary.push([key, ...[xs[0], xs[4], xs[8]].map(x => x!.toFixed(3))].join("\t"));
}
if (process.argv.includes("--raw")) process.stdout.write(tsv);
else console.log(summary.join("\n"));

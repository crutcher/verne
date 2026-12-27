// From the repository root, use nice -n 19 taskset -c 19 bun docs/frontier/rfc02/round-1227/may-i-add/round3/run.ts
import { $ } from "bun";
import { mkdirSync, mkdtempSync } from "node:fs";
import { dir, draw, releases } from "./draw";
import { results } from "./results";
process.chdir(import.meta.dir);
const { HOME, EVAL_WORK } = process.env;
if (!EVAL_WORK) throw Error("Set EVAL_WORK to your scratch directory");
mkdirSync(dir, {recursive: true});
const tmp = mkdtempSync(dir + "/replay-");
process.env.OPENBLAS_NUM_THREADS = "1";
process.env.JULIA_LOAD_PATH = "@stdlib";
process.env.JULIA_DEPOT_PATH = `${dir}/depot:${HOME}/.julia:`;
async function run(v: string, ...args: string[]) {
    const flags = v === releases[0] ? ["--compiled-modules=no", "--compile=min"] : ["--compiled-modules=existing"];
    const j = `${HOME}/.local/opt/julia-${v}/bin/julia`;
    await $`timeout -k 1 105 ${j} -O1 --startup-file=no --threads=1 ${flags} ${args}`;
}
if (process.argv[2] === "inventory") {
    for (const v of releases) await run(v, "inventory.jl", `${dir}/${v}.tsv`);
    await draw();
    for (const v of releases.slice(1)) {
        const plain = async (file: string) => (await Bun.file(file).text()).split("\n").filter(s => s.startsWith("plain\t")).join("\n");
        if (await plain(`${dir}/${v}.draw`) !== await plain(`draw/${v}.draw`)) throw Error("Changed plain draw " + v);
    }
} else {
    for (const [i, v] of releases.entries()) await run(v, "compare.jl", tmp, releases[i+1] ?? "-");
    const table = await results(tmp);
    await Bun.write(tmp + "/results.tsv", table);
    console.log(tmp + "/results.tsv");
    if (table !== await Bun.file("results.tsv").text()) throw Error("Different results from the recorded run");
    for (const order of ["CE", "EC"]) await run(releases[2], "markdown.jl", order);
    await run(releases[3], "markdown.jl");
    for (const mode of ["hot", "cold"]) await run(releases[2], "client.jl", mode);
    await run(releases[3], "client.jl", "installed");
    await run(releases[3], "enumerate.jl");
    const flags = process.argv[2] === "--warm" ? [] : ["--no-cache"];
    await $`timeout -k 1 100 ${HOME}/.local/share/rattle-toolchains/3237c149/antt check ${flags} -j 1 --process-memory 4GiB src`;
}

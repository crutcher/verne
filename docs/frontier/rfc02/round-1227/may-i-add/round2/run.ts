// Use a private copy so even a checkout without the local definition project works.
import { $ } from "bun";
import { mkdtempSync } from "node:fs";
import project from "./antt-project.json";
process.chdir(import.meta.dir);
const { HOME, EVAL_WORK } = process.env;
const tmp = mkdtempSync(`${EVAL_WORK}/flags-`);
const { julia, ...mounts } = project.mounts;
await $`mkdir ${tmp}/definition && cp -R ${julia}/src ${tmp}/definition && cp -R src ${tmp}`;
await Bun.write(`${tmp}/definition/antt-project.json`, JSON.stringify({ ...project, name: "julia", mounts }));
await Bun.write(`${tmp}/antt-project.json`, JSON.stringify({ ...project, mounts: { ...mounts, julia: "./definition" } }));
await $`timeout -k 2 100 ${HOME}/.local/share/rattle-toolchains/3237c149/antt check --no-cache -j 1 --process-memory 4GiB src`.cwd(tmp);

process.env.OPENBLAS_NUM_THREADS = "1";
for (const release of ["rc1", "rc2"]) {
    console.log(release, "normal, minimal, high first, low first");
    const j = `${HOME}/.local/opt/julia-1.14.0-${release}/bin/julia`;
    for (const args of [["flags.jl"], ["--compile=min", "flags.jl"], ["digits.jl", "HL"], ["digits.jl", "LH"]])
        await $`timeout -k 2 35 ${j} -O1 --startup-file=no --threads=1 ${args}`;
}

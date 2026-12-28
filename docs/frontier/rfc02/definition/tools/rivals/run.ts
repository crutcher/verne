// Rebuild the published batches in private folders. Change only a scratch
// copy of the exporter. See README.md for what the two kinds of runs mean.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "../../..");
const u = join(root, "unknown-base");
const a = join(u, "arrays");
const scratch = process.env.EVAL_WORK;
if (!scratch) throw new Error("Set EVAL_WORK to the scratch folder");
const base = join(scratch, "theorems");
mkdirSync(base, { recursive: true });
const work = mkdtempSync(join(base, "export."));
console.log(work);
const copy = join(work, "definition");
for (const dir of ["tools", "prelude", "src", "table.tsv"]) cpSync(join(root, "definition", dir), join(copy, dir), { recursive: true });
const load = (file: string) => readFileSync(file, "utf8");
function insert(file: string, key: string, code: string) {
    const path = join(copy, "tools", file);
    const parts = load(path).split(key);
    if (parts.length !== 2) throw new Error("Expected one insertion point in " + file);
    writeFileSync(path, parts.join(key+code));
}
insert("toy.jl", "\nmodule Toy\n", "const LOG_CALLS = Ref{Any}(nothing)\n");
insert("toy.jl", "\n    question(tt)\n", "    LOG_CALLS[] === nothing || push!(LOG_CALLS[], (tt, w))\n");
insert("toy.jl", "\n        question(asked)\n", "        LOG_CALLS[] === nothing || push!(LOG_CALLS[], (asked, w))\n");
insert("export.jl", 'include("omitted.jl")\n', 'include(joinpath(ENV["THEOREM_TOOL"],"audit.jl"))\n');
insert("export.jl", "    append!(known, named_functions(known))\n", "    audit(programs, [named; methods])\n");

const julia = process.env.JULIA ?? join(process.env.HOME!, ".local/opt/julia-1.14.0-rc1/bin/julia");
const flags = process.argv.slice(2);
const picked = flags.filter(p => !["--check","--no-cache"].includes(p));
const seen = new Set<string>();
const fields = ["calls", "held", "families"];
const sums = Object.fromEntries(fields.map(s => [s, ""]));
function batch(image: string, source: string, script: string, ...args: string[]) {
    if (picked.length && !picked.includes(image)) return;
    seen.add(image);
    const cwd = join(work, image);
    mkdirSync(join(cwd, "src"), {recursive: true});
    if (image.startsWith("Frozen")) {
        const id = image.substring(6);
        const row = load(join(a, "frozen/draw.tsv")).split("\n").find(l => l.startsWith(id+"\t"));
        if (!row) throw new Error(image);
        writeFileSync(join(cwd,"one"), row.replace(/^\d+/, "1")+"\n");
    }
    const result = Bun.spawnSync(["nice", "-n", "19", julia, "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64", script, ...args], {
        cwd,
        env: {...process.env, DEFINITION: copy, THEOREM_IMAGE: image, THEOREM_TOOL: import.meta.dir,
            OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS:"1"}
    });
    const out = result.stdout.toString();
    writeFileSync(join(cwd, "log"), out + result.stderr.toString());
    if (result.exitCode !== 0) throw new Error(image+"\n"+result.stderr);
    console.log(out.split("\n").find(l => l.startsWith("AUDIT ")));
    const events = [...load(join(cwd,"src",source+".antt")).matchAll(/^  adds (\S+?),?  --/gm)].map(m => m[1]);
    const held = load(join(cwd,"held.tsv")).trimEnd().split("\n").slice(1).map(l => l.split("\t")[1]);
    if (!held.length || JSON.stringify(events)!==JSON.stringify(held)) throw new Error("Method list mismatch for "+image);
    for (const key of fields) {
        const data = load(join(cwd,key+".tsv"));
        sums[key] += sums[key] ? data.slice(data.indexOf("\n")+1) : data;
        writeFileSync(join(work,key+".tsv"), sums[key]);
    }
    const calls = load(join(cwd,"calls.tsv")).trimEnd().split("\n").slice(1).map(l => l.split("\t"));
    const totals = [2,3,4,5,6,7,8,9].map(i => calls.reduce((n,r) => n+Number(r[i]), 0));
    console.log("hits per batch (export, probe), old, omitted, applicable, omitted applicable, missing winner, possible ambiguity", ...totals);
    for (const r of calls) if (Number(r[8])+Number(r[9])) console.warn(r.join("\t"));
}
batch("Checked", "Checked", join(u, "image.jl"), "src", "first");
batch("Second", "Second", join(u, "image.jl"), "src", "second");
batch("Sample", "Sample", join(u, "draw/export.jl"), "src/Sample.antt");
batch("Wrapper", "Wrapper", join(u, "draw/digits.jl"), "src/Wrapper.antt");
const images = join(a,"images.jl");
batch("Batch29", "Batch29", images, "src", join(a,"draw.tsv"), "29", "27");
batch("Batch1", "Batch1", images, "src", join(a,"draw.tsv"), ..."1 2 3 8 13 14 18 20 21 22 23 24 25 26 28".split(" "));
const folds = join(a,"folds/synth.jl");
const table = join(a,"folds/draw.tsv");
batch("BatchFolds", "BatchFolds", folds, table);
batch("BatchWrites", "BatchWrites", join(a, "folds/writes.jl"));
for (const id of [2,4,14]) batch("Frozen"+id, "Batch1", images, "src", "one", "1");
const first = join(a,"frozen-loops/first.tsv"), second = join(a,"frozen-loops/second.tsv");
batch("BlindFolds", "BatchFolds", folds, first);
batch("FirstScans", "Scans", join(a,"frozen-loops/scan.jl"), first);
batch("Scans", "Scans", join(a,"frozen-loops/scan.jl"), second);
batch("Reductions", "Reductions", join(a,"switch/images.jl"), first, second, table);
if (picked.some(p => !seen.has(p))) throw new Error("Unknown batch");
if (flags.includes("--check") || flags.includes("--no-cache")) {
    const result = Bun.spawnSync(["nice", "-n","19", "bun", join(import.meta.dir,"check.ts"), work,
        ...(flags.includes("--no-cache") ? ["--no-cache"] : [])], { stdout:"inherit", stderr:"inherit" });
    if (result.exitCode !== 0) throw new Error("AnTT check failed");
}

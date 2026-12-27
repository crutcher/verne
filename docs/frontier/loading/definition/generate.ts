// Generates sets of files, asks the AnTT definition for both traces first, saves them, then runs rc1.
//
//   EVAL_WORK=DIR JULIA=/path/to/julia bun generate.ts [--check] [--family=NAME]
//
// Julia must be 1.14.0-rc1. --check compares the summary with scripts.tsv. RATTLE and ANTT are read
// by project.ts.
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import programs, { render } from "./programs";
import { antt as A, julia as J, writeProject } from "./project";

const own = import.meta.dir;
const work = mkdtempSync(join(process.env.EVAL_WORK!, "scripts-"));
console.error(work);
const group = process.argv.find(arg => arg.startsWith("--family="))?.split("=")[1];
const batch = 48;
function save(path: string, body: string) {
    mkdirSync(dirname(path), {recursive:true});
    writeFileSync(path, body);
}
function run(args: string[], old = false) {
    const env: Record<string,string|undefined> = {...process.env, OPENBLAS_NUM_THREADS:"1", JULIA_NUM_GC_THREADS:"1"};
    if (old) env.JULIA_USE_FLISP_LOWERING = "true";
    else delete env.JULIA_USE_FLISP_LOWERING;
    const r = spawnSync("timeout", ["100", ...args], {cwd:work, env, encoding:"utf8", maxBuffer:16*1024*1024});
    if (r.error) throw r.error;
    if (r.status !== 0) throw Error(args.join(" ") + "\n" + r.stdout.slice(-500) + r.stderr.slice(-1600));
    return r.stdout.trim();
}

writeProject(work);
const unique = new Set<string>();
const all = programs.map((p,i) => ({...render(p), family:p.family, id:i+1}))
    .filter(c => !group || c.family === group);
assert(all.length);
for (const c of all) {
    const signature = JSON.stringify(Object.entries(c.files).sort());
    assert(!unique.has(signature), "duplicate case " + c.id);
    unique.add(signature);
    assert(Object.keys(c.files).length <= 4);
    for (const [path, body] of Object.entries(c.files)) save(join(work,String(c.id),path), body);
}
const header = [
    "from Prim.Native.Nat use ℕ", "from std.Bool use true, false", "from std.List use List, [], ◌∷◌",
    "from loading.Driver use nil, num, cell, alias, into, evaluator, method, macro, link, top, block, scope, unit, define, base, invoke, capture, say, see, has, load, evaluate, fail, at",
    "from loading.Probe use seq, test", "pub cases : List (List ℕ)", "cases = [",
].join("\n");
const predictions: string[][] = [];
for (let i = 0; i < all.length; i += batch) {
    const input = all.slice(i,i+batch).flatMap(c => ["false","true"].map(b => "  test " + b + " " + c.term));
    save(join(work,"src/Lib.antt"), header + "\n" + input.join(",\n") + " ]\n");
    const values = run([A,"nf","--process-memory","2GiB","-j","1","src/Lib.antt","cases"]);
    const rows = values.split(") ∷ ");
    assert.equal(rows.pop(),"[]");
    assert.equal(rows.length,input.length);
    const flat = rows.map(row => {
        assert.match(row, /^\((\d+ ∷ )+\[\]$/);
        const ns = row.slice(1).split(" ∷ ").slice(0,-1);
        assert(ns.length >= 6 && Number(ns[0]) < 4, "model refusal or exhaustion " + row);
        return ns.join(" ");
    });
    for (let j = 0; j < flat.length; j += 2) predictions.push([flat[j],flat[j+1]]);
}
const table = all.map((c,i) => [c.id, c.family, ...predictions[i]].join("\t"));
save(join(work,"predicted.tsv"), table.join("\n") + "\n");
console.error("AnTT predictions saved for", all.length, "scripts on both lowerers");

const results = all.map(() => [] as string[]);
for (const old of [false,true]) for (let i = 0; i < all.length;) {
    let end = i+1;
    while (end < all.length && end-i < 240 && all[i].family !== "delegate" && all[end].family !== "delegate") end++;
    const paths = all.slice(i,end).map(c => join(work,String(c.id),"root.jl"));
    save(join(work,"paths"), paths.join("\n") + "\n");
    const lines = run([J,"-O1","--startup-file=no","--threads=1",join(own,"observe.jl"),old ? "old" : "new","paths"],old).split("\n");
    let pos = 0;
    for (const [j,path] of paths.entries()) {
        assert.equal(lines[pos++],"begin " + path);
        const printed = [];
        while (/^\d+$/.test(lines[pos])) printed.push(lines[pos++]);
        assert.match(lines[pos],/^end( \d+){6}$/);
        results[i+j].push([lines[pos++].slice(4),...printed].join(" "));
    }
    assert.equal(pos, lines.length);
    i = end;
}
// For each literal paste, independently compare the two real Julia runs.
const pairs = all.flatMap((p,i) => p.family === "paste" ? [i] : []);
assert.equal(pairs.length % 2, 0);
for (let i = 0; i < pairs.length; i += 2) assert.deepEqual(results[pairs[i]], results[pairs[i+1]]);
const diffs: string[] = [];
const summary = [["family","first","scripts","match_default","match_flisp","differ","traces_default",
    "ok","undefined","stop","missing","one_file","two_files","three_files","four_files","sha256"]];
for (const family of [...new Set(all.map(c => c.family)), "all"]) {
    const indexes = all.flatMap((c,i) => c.family === family || family === "all" ? [i] : []);
    const count = (test: (i:number) => boolean) => indexes.filter(test).length;
    const passed = [0,1].map(n => count(i => results[i][n] === predictions[i][n]));
    const changed = count(i => results[i][0] !== results[i][1]);
    const traces = new Set(indexes.map(i => results[i][0])).size;
    const outcomes = [0,1,2,3].map(n => count(i => results[i][0].startsWith(n + " ")));
    const sizes = [1,2,3,4].map(n => count(i => Object.keys(all[i].files).length === n));
    const hash = new Bun.CryptoHasher("sha256");
    for (const i of indexes) hash.update(JSON.stringify([all[i],predictions[i],results[i]]) + "\n");
    summary.push([family, all[indexes[0]].id, indexes.length, ...passed, changed, traces,
        ...outcomes, ...sizes, hash.digest("hex")].map(String));
    if (family === "all") for (const i of indexes) {
        if (results[i].some((r,n) => r !== predictions[i][n])) diffs.push(table[i] + "\t" + results[i].join("\t"));
    }
}
save(join(work,"measured.tsv"),table.map((row,i) => row + "\t" + results[i].join("\t")).join("\n") + "\n");
const text = summary.map(row => row.join("\t")).join("\n") + "\n";
if (diffs.length) {
    console.error("Differences",diffs.length,"\n" + diffs.slice(0,6).join("\n"));
    process.exitCode = 1;
}
if (process.argv.includes("--check")) {
    assert(!group,"--check needs the whole suite");
    assert.equal(text,readFileSync(join(own,"scripts.tsv"),"utf8"));
    console.log(summary.at(-1)?.slice(0,-1).join(" "));
} else process.stdout.write(text);

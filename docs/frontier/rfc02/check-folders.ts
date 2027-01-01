#!/usr/bin/env bun
/* Check every proof folder here and name those that fail. A proof about the definition can break when the definition changes, and its folder's
own README goes on saying "proved". So run this after a change of definition/, and every night on the trunk.

    bun check-folders.ts [--cores N] [--limit SECONDS] [--out DIR] [PART OF A PATH ...]

It runs each folder's run.sh, check.sh or check.ts with AnTT's cache (--warm) where the script takes that. A folder with an AnTT library and no
script is copied, and its library is checked against the definition and Rattle's: the generated modules as they are in git, not made again. So
unknown-inputs is checked as its `./antt.sh check src` does it; `bun flatten.ts --all` there makes them again, needs Bazel and isn't run. Each gets
a new, empty work folder of its own under --out, which stays. Set RATTLE and ANTT; JULIA (1.14.0-rc1), RC2 (1.14.0-rc2) and YARDSTICK if they
aren't where they are looked for; JULIA_TREE and JULIA_BIN for proved-repairs, which are about a patched Julia. The scripts see these, and
nothing else of your settings: a longer limit in your shell would change what a script finds. It ends with 1 if something fails, and prints

    checks       the script ended with 0
    fails        and the first line that looks like an error
    time         no answer in --limit seconds (900 if not given): that says nothing about the proof
    needs Bazel  run it by itself, one at a time
    not run      with the reason: it was ended from outside, it wants something that isn't set here, it has no proof, or its turn didn't come

Only "fails" says something against a proof, and only "checks" says something for one. table.tsv is written from the start and after each folder, so a
run that is cut short leaves the rest as "not run". A script that ends with 0 although a part of it isn't checked counts as "checks": what a script
covers stands in its folder's README. */
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {homedir, tmpdir} from "node:os";

const here = import.meta.dir, root = join(here, "../../.."), args = process.argv.slice(2), parts: string[] = [], given = new Map<string,string>();
for (let i = 0; i < args.length; i++) args[i].startsWith("--") ? given.set(args[i].slice(2), args[++i] ?? "") : parts.push(args[i]);
for (const k of given.keys()) if (!["cores","limit","out"].includes(k)) { console.error(`there is no option --${k}`); process.exit(2); }
const cores = Number(given.get("cores") ?? 4), limit = Number(given.get("limit") ?? 900);
const out = given.has("out") ? resolve(given.get("out")!) : mkdtempSync(join(tmpdir(), "folders-"));
mkdirSync(out, {recursive: true});
const opt = join(homedir(), ".local/opt"), rc2 = process.env.RC2 ?? join(opt, "julia-1.14.0-rc2/bin/julia");
const passed = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
    /^(HOME|PATH|USER|LOGNAME|SHELL|LANG|LC_\w+|XDG_\w+|JULIA|JULIA_DEPOT_PATH|RATTLE|ANTT|YARDSTICK|JULIA_TREE|JULIA_BIN)$/.test(k)));
const env = {JULIA: join(opt, "julia-1.14.0-rc1/bin/julia"), ...passed, RC2: rc2, JULIA_RC2: rc2,
    OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1", TERM: "dumb"} as Record<string,string>;
for (const k of ["RATTLE","ANTT"]) if (!env[k]) { console.error(`set ${k}`); process.exit(2); }

type Job = {name: string, cmd: string[], cwd: string, skip?: string, library?: string};
type Row = {name: string, verdict: string, seconds: number, note: string};
const jobs: Job[] = [], text = (f: string) => readFileSync(join(here, f), "utf8");
// what these check is made by another script first, or they only make files
const elsewhere: Record<string, string> = {
    "base-theorems/check.ts": "about Verne on main at 4f8831d69, not about this checkout: see its README",
    "melt-proof/check.ts": "needs one-evaluator, which is only on rfc02/engines",
    // they call Bazel through a tool of theirs, once for each program; run them by themselves, one after the other
    "evaluator/tests/check.ts": "needs Bazel", "loop-compiler/reuse/check.ts": "needs Bazel", "loop-compiler/verified/check.ts": "needs Bazel",
    "definition/tools/rivals/check.ts": "run smoke.ts beside it, which makes its input",
    "prove-base/export/run.sh": "writes the image that prove-base/antt proves things about"};
// these compare with the second candidate
const second = new Set(["subtype-rule/check.sh"]);
const scripts = [...new Bun.Glob("**/{run.sh,check.sh,check.ts}").scanSync(here)].sort();
for (const f of scripts) {
    // a check.ts that the script beside it runs
    if (f.endsWith("check.ts") && ["check.sh", "run.sh"].some(x => scripts.includes(join(dirname(f), x)) && /\bbun (?:\S*\/)?check\.ts/.test(text(join(dirname(f), x))))) continue;
    const s = text(f), shared = ["check-alone", "check-experiment", "prepare.sh"].filter(x => s.includes(x));
    const proof = shared.length > 0 || /antt|checker|project\.sh/i.test(s);
    const builds = /bazel["',]* (?:--batch )?["',]*build|bazel --batch|bazel-bin\/docs/.test(s);
    // a script that hands its arguments to AnTT wants the command
    const passes = /^exec [^\n]*\b(?:ANTT|antt)\b[^\n]*"\$@"$/m.test(s) && !/^\[ \$# -gt 0 \]/m.test(s);
    jobs.push({name: f, cwd: root, cmd: [f.endsWith(".ts") ? "bun" : "bash", join(here, f), ...(passes ? ["check", "src"] : s.includes("--warm") || shared.some(x => x !== "prepare.sh") ? ["--warm"] : [])],
        skip: builds ? "needs Bazel" : !proof ? "no proof" : elsewhere[f]});
}
for (const f of [...new Bun.Glob("**/src/Lib.antt").scanSync(here)].sort()) {
    const d = dirname(dirname(f));
    if (!scripts.some(s => dirname(s) === d)) jobs.push({name: d, cwd: here, cmd: [], library: join(here, d)});
}
const lib = join(env.RATTLE, "antt/lib"), logic = join(env.RATTLE, "rattle/logic");
const mounts = {julia: join(here, "definition"), std: lib, native: join(lib, "native"), text: join(lib, "native-text"), reals: join(lib, "reals"),
    RattleIeee: join(logic, "semantics/ieee"), RattleIntegers: join(logic, "semantics/integers"), RattleFloats: join(logic, "floats"), RattleSep: join(logic, "sep")};
// git doesn't keep this file: the definition's check.sh writes it. A fresh checkout has none, and then nothing that uses the definition checks.
const project = join(here, "definition/antt-project.json");
if (!existsSync(project)) writeFileSync(project, JSON.stringify({name: "julia", "native-extensions": ["nat", "char", "string"],
    mounts: {std: lib, native: mounts.native, text: mounts.text, RattleIeee: mounts.RattleIeee, RattleIntegers: mounts.RattleIntegers}}) + "\n");
function library(from: string, work: string) {
    cpSync(from, join(work, "library"), {recursive: true});
    // the library's own name stands in its imports
    const src = join(from, "src");
    const has = new Set([...new Bun.Glob("*.antt").scanSync(src)].flatMap(f => [...readFileSync(join(src, f), "utf8").matchAll(/^(?:pub )?(?:from|use) (\w+)\./gm)].map(m => m[1])));
    const own = [...has].filter(x => !(x in mounts) && x !== "Prim"), all: Record<string, string> = {...mounts}, native = ["nat", "char", "string"];
    // what it uses of another folder here stands in its project for Bazel
    const bazel = join(from, "antt-bazel.json"), said = existsSync(bazel) ? JSON.parse(readFileSync(bazel, "utf8")) : {mounts: {}};
    for (const [name, path] of Object.entries<string>(said.mounts)) if (!(name in mounts)) {
        all[name] = join(work, "mounts", name);
        mkdirSync(all[name], {recursive: true});
        cpSync(join(from, path, "src"), join(all[name], "src"), {recursive: true});
        writeFileSync(join(all[name], "antt-project.json"), JSON.stringify({name, mounts, "native-extensions": native}));
    }
    writeFileSync(join(work, "library/antt-project.json"), JSON.stringify({name: own.find(x => !(x in all)) ?? said.name ?? "library", mounts: all, "native-extensions": native}));
    return ["bash", "-c", 'cd "$1" && "$2" check -j 2 src', "bash", join(work, "library"), env.ANTT];
}

async function one(j: Job): Promise<Row> {
    const row = (verdict: string, seconds = 0, note = "") => ({name: j.name, verdict, seconds, note});
    if (j.skip) return j.skip === "needs Bazel" ? row(j.skip) : row("not run", 0, j.skip);
    const work = mkdtempSync(join(out, j.name.replaceAll("/", "-") + ".")), log = work + ".log", begun = Date.now();
    const p = Bun.spawn(["nice", "-n", "19", "timeout", "-k", "20", String(limit), ...(j.library ? library(j.library, work) : j.cmd)],
        {cwd: j.cwd, env: {...env, ...(second.has(j.name) ? {JULIA: rc2} : {}), WORK: work, EVAL_WORK: work, TMPDIR: work}, stdin: "ignore", stdout: Bun.file(log), stderr: Bun.file(log + "2")});
    const code = await p.exited, seconds = Math.round((Date.now() - begun) / 1000);
    const said = (readFileSync(log, "utf8") + "\n" + readFileSync(log + "2", "utf8")).split("\n").filter(x => x.trim() && !/: note:|warning:|^Kept in|^[\d.]+ s, \d+ KB/.test(x));
    if (code === 0) return row("checks", seconds);
    if (code === 124 || (code === 137 && seconds >= limit)) return row("time", seconds);
    if ([129, 130, 137, 143].includes(code)) return row("not run", seconds, "ended from outside");
    const wants = said.find(x => /(?:^|: )[Ss]et [A-Z][A-Z_0-9]+\b|has to be on the PATH|unbound variable/.test(x));
    if (wants) return row("not run", seconds, wants.replace(/^.*?: line \d+: /, "").trim().slice(0, 200));
    const error = said.find(x => /\.(antt|jl|ts|sh):\d+:\d+: \w/.test(x)) ?? said.find(x => /error|differ|not admitted|[1-9]\d* not\b|assert/i.test(x)) ?? said.at(-1) ?? "";
    return row("fails", seconds, error.trim().slice(0, 240));
}

const todo = jobs.filter(j => parts.length === 0 || parts.some(p => j.name.includes(p)));
if (todo.length === 0) { console.error("no folder has that name"); process.exit(2); }
const states = ["checks", "fails", "time", "needs Bazel", "not run"], table = join(out, "table.tsv");
const rows = new Map(todo.map(j => [j.name, {name: j.name, verdict: "not run", seconds: 0, note: "its turn didn't come"} as Row]));
const save = () => writeFileSync(table, ["folder\tverdict\tseconds\tnote",
    ...[...rows.values()].map(r => [r.name, r.verdict, r.seconds, r.note.replaceAll("\t", " ")].join("\t"))].join("\n") + "\n");
save();
const queue = [...todo];
await Promise.all(Array.from({length: cores}, async () => {
    for (let j; (j = queue.shift());) {
        const r = await one(j);
        rows.set(j.name, r); save();
        if (!j.skip) console.log(`${r.verdict.padEnd(8)} ${String(r.seconds).padStart(5)} s  ${r.name}${r.note ? "  " + r.note : ""}`);
    }
}));
const of = (v: string) => [...rows.values()].filter(r => r.verdict === v);
console.log(`\n${states.map(v => `${of(v).length} ${v}`).join(", ")}${jobs.length > todo.length ? `; ${jobs.length - todo.length} not asked for` : ""}\n${table}`);
for (const v of ["needs Bazel", "not run"]) for (const r of of(v)) console.log(`  ${v}: ${r.name}${r.note ? ", " + r.note : ""}`);
process.exit(of("fails").length > 0 ? 1 : 0);

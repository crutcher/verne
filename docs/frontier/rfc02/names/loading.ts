// Sets of files, with both lowerers: the definition answers first, then Julia 1.14.0-rc2 with --depwarn=error.
//
//   WORK=DIR bun loading.ts predict|compare loading|files|issue
//   PADDED=1 WORK=DIR bun loading.ts compare loading|files, and then the same without PADDED
//
// The second asks rc2 about the same programs with one `0` at the front of each `toplevel` that a macro returns. A difference with JuliaLowering
// counts as number 8 of DEPARTURES.md if rc2's whole answer is the definition's there. Without that run, it counts as wrong.
//
// An answer is all that the program prints, its standard error stream, the names that are left, and the error that ends it with the name or the
// file that it is about. Not compared: the `LoadError` around that error, and the order between the two streams.
//
// `loading` is the 3,700 programs of programs.ts, `files` the 2,000 of files.ts, and `issue` the one of crutcher/verne#3087. They run in edition
// 1.13 unless files.ts says otherwise; EDITION=14 puts those of `loading` and `issue` in 1.14.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { attempt, COUNT, program } from "./files";
import programs, { expr, fail, file, load, put, render, spelled, type Program } from "./programs";
import { antt, julia, writeProject } from "./project";

const [phase, set] = Bun.argv.slice(2);
const general = Number(process.env.EDITION ?? 13);
const cores = Number(process.env.CORES ?? 8), work = join(process.env.WORK!, set + (general === 13 ? "" : "-" + general));
const PADDED = !!process.env.PADDED, folder = PADDED ? "padded" : "julia";
const exists = (k: number) => expr(`println(Int(isdefined(@__MODULE__, :${k === 11 ? "X" : "Y"})))`, `has 0 ${k}`);
const both = [exists(11), exists(12)];
const issue: Program = { family: "issue", root: [attempt([load()], both), ...both], files: { "part.jl": [put(1, 11), expr("Y = 2", "define 12 (cell 2)"), fail] } };
const drawn = set === "issue" ? [issue] : set === "loading" ? programs : set === "files" ? Array.from({ length: COUNT }, (_, i) => program(i)) : undefined;
if (!drawn) throw Error("loading, files or issue");
const cases = drawn.map(p => ({ ...render(p), family: p.family, edition: p.edition ?? general }));
const signature = (c: (typeof cases)[number]) => c.edition + JSON.stringify(Object.entries(c.files).sort());

async function each<T>(jobs: T[], f: (job: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: cores }, async () => { while (next < jobs.length) { const i = next++; await f(jobs[i], i); } }));
}
async function command(args: string[], cwd: string, old = false) {
  const env: Record<string, string | undefined> = { ...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1" };
  if (old) env.JULIA_USE_FLISP_LOWERING = "true";
  else delete env.JULIA_USE_FLISP_LOWERING;
  const p = Bun.spawn(["nice", "-n", "19", "timeout", "900", ...args], { cwd, stdout: "pipe", stderr: "pipe", env });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { out, err, code };
}
const header = `from Prim.Native.Nat use ℕ
from std.Bool use false, true
from std.List use List, [], ◌∷◌
from julia.Loading use
    alias, at, attempt, base, block, capture, cell, define, evaluate, evaluator, fail, has, into, invoke, link, load, macro, method, nil, num, say, scope, see, top, unit
from naming.Files use seq, test

results : List (List ℕ)
results = [
`;

/** The definition's numbers, written as observe.jl writes rc2's answer. A name is one letter there, with the code of its number. */
function told(xs: number[]) {
  const mark = xs.indexOf(1000), second = xs.indexOf(1000, mark + 1), end = xs.slice(0, 6), about = xs.slice(second + 1);
  if (mark < 6 || second < 0 || about.length !== (end[0] === 1 || end[0] === 3 ? 1 : 0)) throw Error("not a whole answer: " + xs);
  const letter = (n: number, i: number, all: number[]) => n === 10 && (i + 1 === all.length || all[i + 1] === 87) ? "\n" : spelled(n) || String.fromCharCode(n);
  return [...xs.slice(6, mark), "end " + end.join(" ") + " " + (end[0] === 1 ? spelled(about[0]) : end[0] === 3 ? file(about[0]) : "-"),
    xs.slice(mark + 1, second).map(letter).join("")].join("\n");
}

async function predict() {
  const answers: string[][] = cases.map(() => []), size = 24;
  const batches = Array.from({ length: Math.ceil(cases.length / size) }, (_, i) => cases.slice(i * size, i * size + size));
  await each(batches, async (batch, n) => {
    const dir = join(work, "antt", String(n));
    writeProject(dir);
    mkdirSync(join(dir, "src"), { recursive: true });
    const lines = batch.flatMap(c => [false, true].map(old => `  test ${c.edition} ${old} ${c.term}`));
    writeFileSync(join(dir, "src/Lib.antt"), header + lines.join(",\n") + "\n  ]\n");
    const r = await command([antt, "nf", "-j", "1", "--process-memory", "3GiB", "src/Lib.antt", "results"], dir);
    const rows = r.out.replace(/\s+/g, "").split(")∷");
    if (r.code !== 0 || rows.pop() !== "[]" || rows.length !== lines.length) throw Error(`batch ${n}: ${r.code} ${r.err.slice(0, 1500)} ${r.out.slice(-300)}`);
    rows.forEach((row, i) => {
      if (!/^\((\d+∷)+\[\]$/.test(row)) throw Error("not a whole answer: " + row);
      answers[n * size + (i >> 1)][i & 1] = told(row.slice(1, -3).split("∷").map(Number));
    });
  });
  writeFileSync(join(work, "manifest.json"), JSON.stringify({ programs: cases.map(signature), terms: cases.map(c => c.term), answers }));
  console.log(`the definition answered ${cases.length} programs, with both lowerers`);
}

async function compare() {
  const m = JSON.parse(readFileSync(join(work, "manifest.json"), "utf8")) as { programs: string[]; terms: string[]; answers: string[][] };
  if (cases.length !== m.terms.length || cases.some((c, i) => c.term !== m.terms[i] || (!PADDED && signature(c) !== m.programs[i]))) throw Error("The programs have changed: predict again first");
  cases.forEach((c, i) => Object.entries(c.files).forEach(([path, body]) => {
    const f = join(work, folder, String(i), path);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, body);
  }));
  // A program that gives `Base.include` a method has a process of its own.
  const jobs: { old: boolean; ids: number[] }[] = [];
  for (const old of [false, true]) {
    const shared = cases.flatMap((c, i) => (c.family === "delegate" ? [] : [i]));
    for (let i = 0; i < shared.length; i += 200) jobs.push({ old, ids: shared.slice(i, i + 200) });
    cases.forEach((c, i) => { if (c.family === "delegate") jobs.push({ old, ids: [i] }); });
  }
  const said: string[][] = cases.map(() => []);
  await each(jobs, async ({ old, ids }, n) => {
    writeFileSync(join(work, `${folder}/paths-${n}`), ids.map(i => join(work, folder, String(i), "root.jl") + "\t" + cases[i].edition).join("\n") + "\n");
    const r = await command([julia, "--depwarn=error", "-O1", "--startup-file=no", "--threads=1", join(import.meta.dir, "observe.jl"), old ? "old" : "new", `${folder}/paths-${n}`], work, old);
    if (r.code !== 0) throw Error(`Julia, run ${n}: ${r.code}\n${r.out.slice(-300)}\n${r.err.slice(0, 1500)}`);
    const paths = ids.map(i => join(work, folder, String(i), "root.jl"));
    if (r.out !== paths.map(p => p + "\n").join("") || r.err) throw Error(`Julia, run ${n}: ${r.out.slice(-300)}\n${r.err.slice(0, 1500)}`);
    paths.forEach((path, k) => {
      const [out, err] = [".out", ".err"].map(x => readFileSync(path + (old ? ".old" : ".new") + x, "utf8"));
      if (!/^(\d+\n)*end( \d+){6} \S+\n$/.test(out)) throw Error(`program ${ids[k]}: ${out}`);
      said[ids[k]][Number(old)] = out + err;
    });
  });
  writeFileSync(join(work, `said-${folder}.json`), JSON.stringify(said));
  const beside = join(work, "said-padded.json");
  const pads: string[][] | undefined = !PADDED && existsSync(beside) ? JSON.parse(readFileSync(beside, "utf8")) : undefined;
  const eight: string[] = [];
  const sums: Record<string, number[]> = {}, wrong: string[] = [];
  let twoWays = 0, bothFail = 0;
  const ended = (t: string) => Number(/^end (\d+)/m.exec(t)![1]);
  cases.forEach((c, i) => {
    const s = (sums[c.family] ??= [0, 0, 0]);
    s[0]++;
    [0, 1].forEach(k => {
      if (m.answers[i][k] === said[i][k]) { s[1 + k]++; bothFail += Number(ended(said[i][k]) > 0); }
      else (!k && pads?.[i][0] === m.answers[i][0] ? eight : wrong).push([c.family, i, k ? "old" : "new", JSON.stringify(m.answers[i][k]), JSON.stringify(said[i][k])].join("\t"));
    });
    twoWays += Number(said[i][0] !== said[i][1]);
  });
  writeFileSync(join(work, `eight-${folder}.tsv`), eight.join("\n") + "\n");
  writeFileSync(join(work, PADDED ? "wrong-padded.tsv" : "wrong.tsv"), wrong.join("\n") + "\n");
  // Two programs of `paste` differ only in that an `include` is replaced by the text of its file.
  const pairs = cases.flatMap((c, i) => (c.family === "paste" ? [i] : []));
  const unlike = pairs.filter((i, k) => k % 2 === 0 && said[i].join() !== said[pairs[k + 1]].join()).length;
  const ends = [0, 1, 2, 3].map(n => said.filter(s => ended(s[0]) === n).length);
  console.log("family: programs, right with JuliaLowering, right with the old lowerer", JSON.stringify(sums));
  console.log(`${cases.length} programs, ${2 * cases.length} answers: ${wrong.length} wrong, ${eight.length} by number 8, ${bothFail} the same error on both sides, ${2 * cases.length - wrong.length - eight.length - bothFail} the same without an error; in rc2 ${twoWays} differ between the lowerers; ${pairs.length / 2} pairs of paste, ${unlike} unlike; ends in rc2 (ok, undefined, stop, missing file): ${ends.join(", ")}`);
}
await { predict, compare }[phase as "predict" | "compare"]();

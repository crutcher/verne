// The 1,445 programs about world ages: the definition answers first, then Julia 1.14.0-rc2 with --depwarn=error, each program in a process of its own.
//
//   WORK=DIR bun ages-run.ts predict|compare
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { scripts } from "./ages";
import { antt, julia, writeProject } from "./project";

const cores = Number(process.env.CORES ?? 8), work = join(process.env.WORK!, "ages");
// `ages.ts` has no edit for `function f end`, since its own model could not tell a missing function from a missing method.
const cases = [...scripts()].map(c => ({ ...c, edits: c.source.includes("function f end\n") ? ["declare 2 generic", ...c.edits] : c.edits }));
if (new Set(cases.map(c => c.source)).size !== cases.length) throw Error("a program is there twice");
async function each<T>(jobs: T[], f: (job: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: cores }, async () => { while (next < jobs.length) { const i = next++; await f(jobs[i], i); } }));
}
async function command(args: string[], cwd: string) {
  const p = Bun.spawn(["nice", "-n", "19", "timeout", "600", ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1" } });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { out, err, code };
}
const header = `from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from naming.Ages use
    batch, call, caller, closure, declare, elapsed, emitted, fixed, generator, generic, get, invoke, latest, link, method, sameType, save, shape, store, top,
    typed, weak

results : List (List ℕ)
results = [
`;
const list = (xs: string[]) => (xs.length ? "[ " + xs.join(", ") + " ]" : "[]");

async function predict() {
  mkdirSync(join(work, "julia"), { recursive: true });
  const answers: string[] = [], size = 24;
  const batches = Array.from({ length: Math.ceil(cases.length / size) }, (_, i) => cases.slice(i * size, i * size + size));
  await each(batches, async (batch, n) => {
    const dir = join(work, "antt", String(n));
    writeProject(dir);
    mkdirSync(join(dir, "src"), { recursive: true });
    writeFileSync(join(dir, "src/Lib.antt"), header + batch.map(c => `  batch ${list(c.edits.map(e => e.replace(/^write /, "store ")))} ${list(c.queries)}`).join(",\n") + "\n  ]\n");
    const r = await command([antt, "nf", "-j", "1", "--process-memory", "3GiB", "src/Lib.antt", "results"], dir);
    const rows = r.out.replace(/\s+/g, "").split(")∷");
    if (r.code !== 0 || rows.pop() !== "[]" || rows.length !== batch.length) throw Error(`batch ${n}: ${r.code} ${r.err.slice(0, 1500)} ${r.out.slice(-300)}`);
    rows.forEach((row, i) => {
      const xs = row.slice(1, -3).split("∷");
      if (!/^\((\d+∷)+\[\]$/.test(row) || xs.length !== batch[i].queries.length + 1) throw Error("not a whole answer: " + row);
      answers[n * size + i] = (xs[0] === "0" ? "" : "a row refused\n") + xs.slice(1).join("\n") + "\n";
    });
  });
  writeFileSync(join(work, "manifest.json"), JSON.stringify({ sources: cases.map(c => c.source), answers }));
  console.log(`the definition answered ${cases.length} programs, ${cases.reduce((n, c) => n + c.queries.length, 0)} numbers`);
}

async function compare() {
  const m = JSON.parse(readFileSync(join(work, "manifest.json"), "utf8")) as { sources: string[]; answers: string[] };
  if (cases.some((c, i) => c.source !== m.sources[i])) throw Error("The programs have changed: predict again first");
  const said: { out: string; err: string; code: number }[] = [];
  await each(cases, async (c, i) => {
    writeFileSync(join(work, `julia/${i}.jl`), c.source);
    said[i] = await command([julia, "--depwarn=error", "-O1", "--startup-file=no", "--threads=1", `${i}.jl`], join(work, "julia"));
  });
  if ((await command([julia, "--startup-file=no", "-e", "print(VERSION)"], work)).out !== "1.14.0-rc2") throw Error("another Julia");
  // A program that calls a function which isn't there yet ends: it catches only a `MethodError`. The same program is asked again with that error
  // caught too, so that the answers after it are compared as well.
  const again: { out: string; err: string; code: number }[] = [];
  await each(cases.flatMap((_, i) => (m.answers[i].includes("9006\n") ? [i] : [])), async i => {
    const source = cases[i].source.replaceAll("err isa MethodError || rethrow()\n", "err isa MethodError || err isa UndefVarError && err.var === :f || rethrow()\n")
      .replace(/(err\.var === :f \|\| rethrow\(\)\n\s*)println\(1\)/g, "$1println(err isa MethodError ? 1 : 9006)");
    writeFileSync(join(work, `julia/${i}-caught.jl`), source);
    again[i] = await command([julia, "--depwarn=error", "-O1", "--startup-file=no", "--threads=1", `${i}-caught.jl`], join(work, "julia"));
  });
  const sums: Record<string, number[]> = {}, wrong: string[] = [];
  let by5 = 0, ended = 0;
  cases.forEach((c, i) => {
    const s = (sums[c.family] ??= [0, 0]), a = m.answers[i], b = said[i];
    s[0]++;
    // number 5: the first line is a difference of two worlds. Both sides must say whether there is one
    const rest = (t: string) => (c.family === "counter" ? String(Number(t.slice(0, t.indexOf("\n"))) > 0) + t.slice(t.indexOf("\n")) : t);
    const ends = a.indexOf("9006\n"); // a function that is not there yet: `UndefVarError`, which the program does not catch
    const right = ends < 0 ? b.code === 0 && !b.err && rest(a) === rest(b.out)
      : b.code === 1 && a.slice(0, ends) === b.out && b.err.startsWith("ERROR: LoadError: UndefVarError: `f` not defined in `Main`\n") && again[i].code === 0 && !again[i].err && a === again[i].out;
    if (right) { s[1]++; ended += Number(ends >= 0); by5 += Number(ends < 0 && a !== b.out); }
    else wrong.push([c.family, i, a.replaceAll("\n", " "), b.out.replaceAll("\n", " "), b.code, b.err.split("\n")[0]].join("\t"));
  });
  writeFileSync(join(work, "wrong.tsv"), wrong.join("\n") + "\n");
  console.log("family: programs, right", JSON.stringify(sums), `of these only the number of worlds differs (number 5): ${by5}; the same error on both sides, an UndefVarError for a later function: ${ended}; wrong ${wrong.length}`);
}
await { predict, compare }[process.argv[2] as "predict" | "compare"]();

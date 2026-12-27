// Module graphs: the definition answers first, then Julia 1.14.0-rc2.
//
//   WORK=DIR bun graphs.ts predict|compare|settle|summary names|circles FIRST COUNT
//
// `predict` lets AnTT evaluate every program and stores a manifest of programs and answers. `compare` refuses if anything in it has changed, and
// asks Julia with --depwarn=error. `settle` asks Julia again about the places in DEPARTURES.md: a question about an older world is asked at that
// world, and an import that the rule leaves out is left out. `summary` counts; what `settle` doesn't explain is wrong.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { circle } from "./circles";
import { graph, render, type Graph } from "./graph";
import { antt, julia, repaired, writeProject } from "./project";

const [phase, set, first, count] = Bun.argv.slice(2);
const draw = { names: graph, circles: circle }[set];
if (!process.env.WORK || !draw || !(Number(count) > 0)) throw Error("WORK=DIR bun graphs.ts predict|compare|settle|summary names|circles FIRST COUNT");
const work = join(process.env.WORK, `${set}-${first}-${count}`);
const cores = Number(process.env.CORES ?? 8);
const path = (f: string) => join(work, f);
const write = (f: string, s: string) => writeFileSync(path(f), s);
const read = (f: string) => readFileSync(path(f), "utf8");
const ids = Array.from({ length: Number(count) }, (_, i) => Number(first) + i);
const programs: Graph[] = ids.map(i => draw(i));

/** Runs the jobs on `cores` processes at a time. */
async function each<T>(jobs: T[], f: (job: T, index: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: cores }, async () => {
    while (next < jobs.length) { const i = next++; await f(jobs[i], i); }
  }));
}
async function command(args: string[], cwd: string, limit = 1200) {
  const p = Bun.spawn(["nice", "-n", "19", "timeout", String(limit), ...args], {
    cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1" },
  });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { out, err, code };
}
const chunks = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

// ---- The definition

type Answer = { rows: number[]; said: string; left: number[] };
const listing = (xs: (string | number)[]) => (xs.length ? "[ " + xs.join(", ") + " ]" : "[]");
const term = (g: Graph) =>
  `batch ${g.edition !== "1.13"} ${g.size} ${listing(g.bare)} ${listing(g.events.map(e => e.expr.startsWith(":(macro ") ? e.term.replace("letConst", "letMacro") : e.term.replace(/^write /, "write_ ")))} ` +
  listing(g.queries.map(([w, m, x]) => `(${w}, (${m}, ${x}))`));
const header = `from Prim.Native.Nat use ℕ
from std.Bool use false, true
from std.List use List, [], ◌∷◌
from naming.Graphs use batch, flag, letConst, letGlobal, letMacro, probe, take, useAll, write_

results : List (List ℕ)
results = [
`;
const width = (g: Graph) => g.events.length + 10 * g.queries.length;

async function predict() {
  mkdirSync(path("julia"), { recursive: true });
  const batches = chunks(programs, 16), answers: Answer[][] = [];
  await each(batches, async (batch, n) => {
    const dir = path(`antt/${n}`);
    writeProject(dir);
    mkdirSync(join(dir, "src"), { recursive: true });
    writeFileSync(join(dir, "src/Lib.antt"), header + batch.map(g => "  " + term(g)).join(",\n") + "\n  ]\n");
    const r = await command([antt, "nf", "-j", "1", "--process-memory", "3GiB", "src/Lib.antt", "results"], dir);
    if (r.code !== 0) throw Error(`batch ${n}: ${r.code} ${r.err.slice(0, 1500)} ${r.out.slice(-300)}`);
    const parts = r.out.replace(/\s+/g, "").split(")∷");
    if (parts.pop() !== "[]" || parts.length !== batch.length) throw Error(`batch ${n}: ${parts.length} answers`);
    answers[n] = parts.map((p, i) => {
      if (!/^\((\d+∷)+\[\]$/.test(p)) throw Error("not a whole answer: " + p.slice(-100));
      const xs = p.slice(1, -3).split("∷").map(Number), w = width(batch[i]), end = xs.indexOf(1000, w + 1);
      const left = xs.slice(end + 1);
      if (xs[w] !== 1000 || left.length !== batch[i].events.length) throw Error("an answer of another length");
      return { rows: xs.slice(0, w), said: Buffer.from(xs.slice(w + 1, end)).toString(), left };
    });
  });
  write("manifest.json", JSON.stringify({ runner, sources: programs.map(g => render(g).source), editions: programs.map(g => g.edition ?? "1.14"), answers: answers.flat() }));
  const rows = programs.reduce((n, g) => n + width(g), 0);
  console.log(`the definition answered ${programs.length} programs, ${rows} numbers`);
}

// ---- Julia

const runner = `string(VERSION) in ("1.14.0-rc2", "1.14.0-rc2.0") || error(VERSION)
include(ARGS[1])
for line in eachline(ARGS[2])
    file, edition = split(line)
    m = Module(:Trial)
    Core.set_edition(m, VersionNumber(edition))
    open(file * ".out", "w") do out
        open(file * ".err", "w") do err
            redirect_stdio(stdout=out, stderr=err) do
                Base.include(m, abspath(file))
            end
        end
    end
    println(file)
    flush(stdout)
end
`;
type Asked = { rows: number[]; said: string } | { stopped: string };
async function ask(tag: string, graphs: Graph[], by = (_: number) => julia): Promise<Asked[]> {
  mkdirSync(path("julia"), { recursive: true });
  write("run.jl", runner);
  const files = graphs.map((g, i) => {
    const f = `julia/${tag}-${i}.jl`;
    write(f, render(g).source);
    return f;
  });
  const stopped = new Map<string, string>();
  const jobs = [...new Set(graphs.map((_, i) => by(i)))].flatMap(exe =>
    chunks(files.flatMap((f, i) => (by(i) === exe ? [`${f} ${graphs[i].edition ?? "1.14"}`] : [])), 100).map(lines => ({ exe, lines })));
  await each(jobs, async ({ exe, lines }, n) => {
    while (lines.length) {
      write(`julia/${tag}-list-${n}`, lines.join("\n") + "\n");
      const r = await command([exe, "--depwarn=error", "-O1", "--startup-file=no", "--threads=1", "run.jl", join(import.meta.dir, "GraphProbe.jl"), `julia/${tag}-list-${n}`], work);
      const done = r.out.split("\n").filter(Boolean).length;
      if (r.code === 0 && done !== lines.length) throw Error("Julia ended early");
      if (r.code !== 0) {
        if (done >= lines.length) throw Error(r.err.slice(0, 1500));
        stopped.set(lines[done].split(" ")[0], r.err.slice(0, 600));
      }
      lines = r.code === 0 ? [] : lines.slice(done + 1);
    }
  });
  return files.map((f, i) => {
    if (stopped.has(f)) return { stopped: stopped.get(f)! };
    const rows = read(f + ".out").split("\n").filter(Boolean).map(Number);
    if (rows.length !== width(graphs[i]) || rows.some(Number.isNaN)) return { stopped: `${rows.length} answers of ${width(graphs[i])}` };
    return { rows, said: read(f + ".err") };
  });
}

// ---- What differs, and what DEPARTURES.md says about it

const fields = ["value", "defined", "owner", "public", "exported", "names", "all", "imported", "usings", "allFlags"];
// value, defined, owner, and `names` with `all=true` (DEPARTURES.md, found after the run)
const named = (field: number) => field < 3 || field === 6 || field === 9;
const load = () => JSON.parse(read("manifest.json")) as { runner: string; sources: string[]; editions: string[]; answers: Answer[] };
const differs = (a: Answer, b: Asked) => "stopped" in b || a.said !== b.said || a.rows.some((x, i) => x !== b.rows[i]);

/** The numbers of the questions about an older world that differ in what a later constant can change: `named` below. */
function older(g: Graph, a: Answer, b: { rows: number[] }) {
  const out = new Set<number>();
  a.rows.forEach((x, i) => {
    const q = Math.floor((i - g.events.length) / 10), field = (i - g.events.length) % 10;
    if (x !== b.rows[i] && q >= 0 && named(field) && g.queries[q][0] < g.events.length) out.add(q);
  });
  return [...out];
}

/** Without the warnings about a cycle that comes back by a plain `using`: rc2 has none there (number 3). */
function without_using(a: Answer) {
  const ways = a.left.map(x => x % 4).filter(x => x > 1);
  let n = 0;
  return a.said.split("\n").filter(l => !l.includes(" forms a cycle, ") || ways[n++] === 3).join("\n");
}

async function compare() {
  const m = load();
  if (m.runner !== runner || programs.some((g, i) => render(g).source !== m.sources[i])) throw Error("The programs have changed: predict again first");
  write("rc2.json", JSON.stringify(await ask("all", programs)));
}

/** Is action `k` a `global x` that a later import replaces? */
function replaced(g: Graph, a: Answer, k: number) {
  const t = /^letGlobal (\(\d+, \d+\))/.exec(g.events[k].term);
  return !!t && g.events.some((e, i) => i > k && a.left[i] >= 4 && e.term.startsWith(`take ${t[1]} `));
}

async function settle() {
  const { answers } = load(), rc2: Asked[] = JSON.parse(read("rc2.json"));
  const without: { id: number; g: Graph }[] = [], cut: { id: number; q: number; g: Graph }[] = [];
  programs.forEach((g, i) => {
    if (!differs(answers[i], rc2[i])) return;
    // numbers 3 and 6: the same questions, without the imports that the rule leaves out, and to the Julia with the repair
    if (answers[i].left.some(x => x >= 4 || x === 1)) without.push({ id: i, g: { ...g, events: g.events.map((e, k) => (answers[i].left[k] % 4 === 1 ? { ...e, expr: ":(nothing)", term: "nothing" } : e)) } });
  });
  const weak = (id: number) => answers[id].left.some(x => x >= 4);
  if (!repaired && without.some(x => weak(x.id))) throw Error("REPAIRED must name the Julia with the repair of number 6");
  const which = (id: number) => (weak(id) ? repaired! : julia);
  const second = await ask("without", without.map(x => x.g), k => which(without[k].id));
  const base = new Map(without.map((x, k) => [x.id, second[k]]));
  programs.forEach((g, i) => {
    const b = base.get(i) ?? rc2[i], from = without.find(x => x.id === i)?.g ?? g;
    if (!differs(answers[i], b) || "stopped" in b) return;
    for (const q of older(g, answers[i], b)) {
      const [w, k, x] = g.queries[q];
      cut.push({ id: i, q, g: { ...from, events: from.events.slice(0, w), queries: [[w, k, x]] } });
    }
  });
  const third = await ask("cut", cut.map(x => x.g), k => which(cut[k].id));
  // number 7: rc2 as it is, on the program without the declarations that an import replaces
  const bare = without.filter(x => weak(x.id));
  const fourth = await ask("bare", bare.map(({ id, g }) => ({ ...g, events: g.events.map((e, k) => (replaced(programs[id], answers[id], k) ? { ...e, expr: ":(nothing)", term: "nothing" } : e)) })));
  write("settled.json", JSON.stringify({ bare: bare.map((x, k) => [x.id, fourth[k]]), without: [...base], cut: cut.map((x, k) => [x.id, x.q, third[k]]) }));
}

function summary() {
  const { answers } = load(), rc2: Asked[] = JSON.parse(read("rc2.json"));
  const settled = existsSync(path("settled.json")) ? JSON.parse(read("settled.json")) : { without: [], cut: [], bare: [] };
  const bare = new Map<number, Asked>(settled.bare), without = new Map<number, Asked>(settled.without), cuts = new Map<string, Asked>(settled.cut.map(([i, q, a]: any) => [`${i} ${q}`, a]));
  const sums = { programs: programs.length, same: 0, "by number 2": 0, "by number 3": 0, "by numbers 2 and 3": 0, "by number 6, some also by 2 or 3": 0, "by numbers 6 and 7": 0, wrong: 0 };
  const lines: string[] = [], kinds = new Map<string, number>();
  programs.forEach((g, i) => {
    const a = answers[i];
    if (!differs(a, rc2[i])) { sums.same++; return; }
    const b = without.get(i) ?? rc2[i];
    if ("stopped" in b) { sums.wrong++; lines.push([ids[i], "stopped", b.stopped.split("\n")[0]].join("\t")); return; }
    const wrong: string[] = [];
    let by2 = false, by7 = false;
    const by6 = without.has(i) && a.left.some(x => x >= 4);
    const by3 = a.left.some(x => x % 4 === 1) && without.has(i) || a.said !== b.said && without_using(a) === b.said;
    a.rows.forEach((x, k) => {
      if (x === b.rows[k]) return;
      const j = k - g.events.length, q = Math.floor(j / 10), at = cuts.get(`${i} ${q}`);
      const [w, , name] = j < 0 ? [0, 0, 0] : g.queries[q];
      // a later constant of that name, or of one that it is imported as, which rc2 lets the older world see
      const names = new Set([name, ...g.events.flatMap(e => { const t = /^take \(\d+, (\d+)\) \(\d+, (\d+)\)/.exec(e.term); return t && +t[1] === name ? [+t[2]] : []; })]);
      const later = j >= 0 && g.events.slice(w).some(e => { const t = /^letConst \(\d+, (\d+)\)/.exec(e.term); return !!t && names.has(+t[1]); });
      if (j >= 0 && named(j % 10) && later && at && !("stopped" in at) && at.rows[at.rows.length - 10 + (j % 10)] === x) { by2 = true; return; }
      // number 7: the owner of a name without a meaning is the one that rc2 names when the replaced `global x` was never there
      const plain = bare.get(i), at0 = g.events.length + 10 * q;
      if (j >= 0 && j % 10 === 2 && !a.rows[at0 + 1] && !b.rows[at0 + 1] && plain && !("stopped" in plain) && plain.rows[k] === x) { by7 = true; return; }
      wrong.push([ids[i], j < 0 ? `${k} ${g.events[k].term}` : g.queries[q].join(","), j < 0 ? "status" : fields[j % 10], x, b.rows[k]].join("\t"));
    });
    if (a.said !== b.said && !by3 || by3 && without_using(a) !== b.said && a.said !== b.said) wrong.push([ids[i], "", "warnings", JSON.stringify(a.said), JSON.stringify(b.said)].join("\t"));
    if (wrong.length) {
      sums.wrong++; lines.push(...wrong);
      for (const f of new Set(wrong.map(l => l.split("\t")[2]))) kinds.set(f, (kinds.get(f) ?? 0) + 1);
    } else sums[by7 ? "by numbers 6 and 7" : by6 ? "by number 6, some also by 2 or 3" : by3 ? (by2 ? "by numbers 2 and 3" : "by number 3") : "by number 2"]++;
  });
  write("wrong.tsv", ["program\twhere\twhat\tdefinition\trc2", ...lines].join("\n") + "\n");
  console.log(set, first, count, JSON.stringify({ ...sums, warnings: rc2.reduce((n, b) => n + ("said" in b ? b.said.split("WARNING:").length - 1 : 0), 0), wrongIn: Object.fromEntries(kinds) }));
}

const phases: Record<string, () => unknown> = { predict, compare, settle, summary };
if (!phases[phase]) throw Error("predict, compare, settle or summary");
await phases[phase]();

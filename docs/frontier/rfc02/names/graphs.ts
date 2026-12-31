// Module graphs: the definition answers first, then Julia 1.14.0-rc2.
//
//   WORK=DIR bun graphs.ts predict|compare|settle|summary names|circles|long FIRST COUNT
//
// `predict` lets AnTT evaluate every program and stores a manifest of programs and answers. `compare` refuses if anything in it has changed, and
// asks Julia with --depwarn=error. `settle` asks Julia again about the places in DEPARTURES.md, with other programs, see below. `summary` counts;
// what `settle` doesn't explain is wrong.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { circle } from "./circles";
import { graph, render, type Graph } from "./graph";
import { long, relays } from "./long";
import { antt, julia, repaired, writeProject } from "./project";

const [phase, set, first, count] = Bun.argv.slice(2);
const draw = { names: graph, circles: circle, long }[set];
if (!process.env.WORK || !draw || !(Number(count) > 0)) throw Error("WORK=DIR bun graphs.ts predict|compare|settle|summary names|circles|long FIRST COUNT");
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
//
// The rule's whole answer is held against rc2's: every number, and every byte of the standard error stream. Where they differ, the programs below
// are asked too, and each number has to be the one of the program that DEPARTURES.md names for its place. A program that rc2 can't finish, here or
// there, is wrong.
//
//   kept   without the imports that the rule leaves out in edition 1.13: an `import` names the source that the name has already   (number 3)
//   plain  the same, and without each `global x` that an import replaces: what follows is as if it had never been  (number 6)
//   cut    the one of these two that the world belongs to, stopped at that world                                  (number 2)
//   lost   the same, stopped after an import that the rule warns about and rc2 doesn't: the name had a meaning there, and then has none (numbers 3, 9)
//
// The Julia with the repair names another owner after some of the imports of number 6. There the owner has to be the one that `plain` has on rc2
// itself (number 7).

const fields = ["value", "defined", "owner", "public", "exported", "names", "all", "imported", "usings", "allFlags"];
// What a later constant changes in an older world: value, defined, owner, and `names` with `all=true` (number 2)
const named = [0, 1, 2, 6, 9];
// What belongs to a world as a whole. The public flag and the list of used modules don't, so `names` can change without a new constant.
const ofWorld = [0, 1, 2, 4];
const load = () => JSON.parse(read("manifest.json")) as { runner: string; sources: string[]; editions: string[]; answers: Answer[] };
type Rows = { rows: number[]; said: string };
const same = (a: Rows, b: Asked) => !("stopped" in b) && a.said === b.said && a.rows.length === b.rows.length && a.rows.every((x, i) => x === b.rows[i]);
const nothing = { expr: ":(nothing)", term: "nothing" };
const target = (term: string) => /^take (\(\d+, \d+\)) (\(\d+, \d+\))/.exec(term)?.slice(1) ?? [];
const pair = (key: string) => key.slice(1, -1).split(", ").map(Number) as [number, number];

// what Graphs.antt says about an action
const kind = (x: number) => x % 4, replaces = (x: number) => (x & 4) !== 0, before = (x: number) => (x & 8) !== 0;
const leaves = (a: Answer) => a.left.some(x => kind(x) === 1);
const weak = (a: Answer) => a.left.some(replaces);
const without = (g: Graph, out: (k: number) => boolean): Graph => ({ ...g, events: g.events.map((e, k) => (out(k) ? { ...e, ...nothing } : e)) });
// Such an `import` still turns `using` into `import`, as rc2 does where every step back is an import by name.
const keptOf = (g: Graph, a: Answer): Graph => ({ ...g, events: g.events.map((e, k) => {
  if (kind(a.left[k]) !== 1) return e;
  const old = g.events.slice(0, k).findLast((f, i) => kind(a.left[i]) !== 1 && target(f.term)[0] === target(e.term)[0]);
  if (!old || !e.term.endsWith(" true true")) return { ...e, ...nothing };
  return { ...e, expr: old.expr.replace("using", "import"), term: old.term.replace("false true", "true true") };
}) });
/** Is action `k` a `global x` that a later import replaces? */
const replaced = (g: Graph, a: Answer, k: number) => {
  const t = /^letGlobal (\(\d+, \d+\))/.exec(g.events[k].term);
  return !!t && g.events.some((e, i) => i > k && replaces(a.left[i]) && target(e.term)[0] === t[1]);
};
const plainOf = (g: Graph, a: Answer) => without(keptOf(g, a), k => replaced(g, a, k));

/** What each action wrote to the standard error stream */
const parts = (a: Rows, g: Graph) => {
  const out = a.said.split("\x1f");
  if (out.length !== g.events.length + 1 || out.pop()) throw Error("the standard error stream isn't in one part for each action");
  return out;
};

// The definition may stop at a route that is longer than its searches, if it says so. Until then its answer has to be rc2's.
const gaveUp = (a: Answer) => a.rows.includes(9000);
const rightUntil = (a: Answer, b: Asked, g: Graph) => {
  if ("stopped" in b) return false;
  const k = a.rows.indexOf(9000), ours = parts(a, g), theirs = parts(b, g);
  if (k >= g.events.length) // it only stops at a read: all else is there to be compared
    return a.said === b.said && a.rows.every((x, i) => x === 9000 || x === b.rows[i]);
  return ours[k] === "a name from a module that isn't here whole" && a.rows.slice(0, k).every((x, i) => x === b.rows[i] && ours[i] === theirs[i]);
};

async function compare() {
  const m = load();
  if (m.runner !== runner || programs.some((g, i) => render(g).source !== m.sources[i])) throw Error("The programs have changed: predict again first");
  write("rc2.json", JSON.stringify(await ask("all", programs)));
}

type Settled = { numbers: number[]; wrong: string[]; unclear: number };
/** Settles programs with the answers of one Julia, which for number 6 may be the one with the repair. `plains` then has rc2's own answers without the `global x`; else they are put there. */
async function settleWith(tag: string, exe: string, todo: number[], repair: boolean, plains: Map<number, Asked>): Promise<Map<number, Settled>> {
  const { answers } = load(), by = () => exe;
  const first = await ask(tag + "-kept", todo.map(i => keptOf(programs[i], answers[i])), by);
  // the repaired Julia takes these imports itself
  const second = repair ? first : await ask(tag + "-plain", todo.map(i => plainOf(programs[i], answers[i])), by);
  if (!repair) todo.forEach((i, n) => plains.set(i, second[n]));
  const out = new Map<number, Settled>(todo.map(i => [i, { numbers: [], wrong: [], unclear: 0 }]));
  const cuts: { i: number; q: number; j: number[]; g: Graph }[] = [], losses: { i: number; k: number; g: Graph }[] = [];
  todo.forEach((i, n) => {
    const g = programs[i], a = answers[i], kept = first[n], plain = second[n], s = out.get(i)!, numbers = new Set<number>();
    const fail = (where: string, what: string, x: unknown, y: unknown) => s.wrong.push([ids[i], where, what, x, y].join("\t"));
    if ("stopped" in kept || "stopped" in plain) return fail("", "stopped", "", "");
    if (leaves(a)) numbers.add(3);
    if (weak(a)) numbers.add(6);
    const turn = a.left.findIndex(replaces), since = turn < 0 ? Infinity : turn; // worlds up to `since` are from before the first such import
    const ours = parts(a, g), early = parts(kept, g), late = parts(plain, g);
    g.events.forEach((e, k) => {
      const b = k < since ? kept : plain, theirs = (k < since ? early : late)[k], where = `${k} ${e.term}`;
      if (a.rows[k] !== b.rows[k]) fail(where, "status", a.rows[k], b.rows[k]);
      if (ours[k] === theirs) return;
      // The warning that rc2 doesn't give: the way back is a plain `using`. Or it ended at the `global x` that this import replaces: without that
      // declaration it goes on, by a plain `using`.
      const mute = kind(a.left[k]) === 2 || !repair && replaces(a.left[k]) && kind(a.left[k]) === 3;
      if (!mute || ours[k].split("\n").filter(l => !l.includes(" forms a cycle, ")).join("\n") !== theirs) return fail(where, "stderr", JSON.stringify(ours[k]), JSON.stringify(theirs));
      numbers.add(before(a.left[k]) ? 3 : 9);
      const from = k < since || repair ? keptOf(g, a) : plainOf(g, a), [to, by] = target(e.term).map(pair);
      losses.push({ i, k, g: { ...from, events: from.events.slice(0, k + 1), queries: [[k, ...by], [k, ...to], [k + 1, ...by], [k + 1, ...to]] } });
    });
    g.queries.forEach(([w, m, x], q) => {
      const at = g.events.length + 10 * q, b = w <= since ? kept : plain;
      const off = fields.map((_, j) => j).filter(j => {
        if (a.rows[at + j] === b.rows[at + j]) return false;
        const p = repair && fields[j] === "owner" && w > since ? plains.get(i) : undefined;
        if (!p || "stopped" in p || p.rows[at + j] !== a.rows[at + j]) return true;
        s.numbers.push(7);
        return false;
      });
      if (!off.length) return;
      // a later constant of that name, or of one that it is imported as, which rc2 lets the older world see
      const names = new Set([x, ...g.events.flatMap(e => { const t = target(e.term).map(pair); return t.length && t[0][1] === x ? [t[1][1]] : []; })]);
      const later = g.events.slice(w).some(e => { const t = /^letConst \(\d+, (\d+)\)/.exec(e.term); return !!t && names.has(+t[1]); });
      if (w < g.events.length && later && off.every(j => named.includes(j))) {
        const from = w <= since || repair ? keptOf(g, a) : plainOf(g, a);
        cuts.push({ i, q, j: [...new Set([...off, ...ofWorld])], g: { ...from, events: from.events.slice(0, w), queries: [[w, m, x]] } });
      } else off.forEach(j => fail(g.queries[q].join(), fields[j], a.rows[at + j], b.rows[at + j]));
    });
    s.numbers = [...new Set([...s.numbers, ...numbers])];
  });
  const third = await ask(tag + "-cut", cuts.map(c => c.g), by), fourth = await ask(tag + "-lost", losses.map(c => c.g), by);
  cuts.forEach(({ i, q, j, g }, n) => {
    const s = out.get(i)!, b = third[n], at = programs[i].events.length + 10 * q;
    s.numbers = [...new Set([...s.numbers, 2])];
    for (const f of j) if ("stopped" in b || b.rows[g.events.length + f] !== answers[i].rows[at + f])
      s.wrong.push([ids[i], g.queries[0].join(), fields[f], answers[i].rows[at + f], "stopped" in b ? "stopped" : b.rows[g.events.length + f]].join("\t"));
  });
  losses.forEach(({ i, k, g }, n) => {
    const s = out.get(i)!, b = fourth[n];
    const has = (q: number, field: string) => (b as Rows).rows[g.events.length + 10 * q + fields.indexOf(field)];
    // A `global x` without a value isn't defined, but it has an owner, which it loses here. `summary` counts the programs that rest on this.
    const only = !("stopped" in b) && !has(0, "defined") && has(0, "owner") !== g.queries[0][1] && has(2, "owner") !== has(0, "owner");
    if (only) s.unclear++;
    if ("stopped" in b || !(has(0, "defined") || only) || has(2, "defined") || has(3, "defined")) s.wrong.push([ids[i], `${k} ${g.events[k].term}`, "not lost by this import", "",
      "stopped" in b ? "stopped" : [0, 1, 2, 3].map(q => has(q, "defined") + ":" + has(q, "owner")).join()].join("\t"));
  });
  return out;
}

async function settle() {
  const { answers } = load(), rc2: Asked[] = JSON.parse(read("rc2.json"));
  const todo = programs.flatMap((_, i) => (gaveUp(answers[i]) || same(answers[i], rc2[i]) || "stopped" in rc2[i] ? [] : [i]));
  const plains = new Map<number, Asked>();
  const stock = await settleWith("stock", julia, todo, false, plains);
  // A program that did something with the `global x` before the import replaced it isn't the one without it.
  const rest = todo.filter(i => stock.get(i)!.wrong.length && weak(answers[i]));
  if (rest.length && !repaired) console.log(`REPAIRED isn't set: ${rest.length} programs with number 6 stay wrong`);
  const other = rest.length && repaired ? await settleWith("repaired", repaired, rest, true, plains) : new Map<number, Settled>();
  write("settled.json", JSON.stringify({ stock: [...stock], repaired: [...other] }));
}

function summary() {
  const { answers } = load(), rc2: Asked[] = JSON.parse(read("rc2.json")), settled = JSON.parse(read("settled.json"));
  const stock = new Map<number, Settled>(settled.stock), other = new Map<number, Settled>(settled.repaired);
  const sums = { programs: programs.length, same: 0, "of these with an error on both sides": 0, wrong: 0, listed: 0, "of these only by the repaired Julia": 0, "of these with a loss that only the owner shows": 0, "a run that stopped": 0 };
  const lines: string[] = [], numbers: Record<string, number> = {}, repairedOnly: string[] = [];
  const gave = new Map<number, number>();
  programs.forEach((g, i) => {
    const a = answers[i], b = rc2[i];
    if (set === "long" && gaveUp(a) && !a.rows.some(x => x > 9000)) {
      const ok = relays(ids[i]) > 18 && rightUntil(a, b, g);
      if (ok) gave.set(relays(ids[i]), (gave.get(relays(ids[i])) ?? 0) + 1);
      else { sums.wrong++; lines.push([ids[i], "", `stopped with ${relays(ids[i])} relays`, a.rows.indexOf(9000), g.events.length].join("\t")); }
      return;
    }
    if (a.rows.some(x => x >= 9000)) throw Error("the definition stopped in program " + ids[i]);
    if ("stopped" in b) { sums["a run that stopped"]++; sums.wrong++; lines.push([ids[i], "", "stopped", "", b.stopped.split("\n")[0]].join("\t")); return; }
    if (same(a, b)) { sums.same++; sums["of these with an error on both sides"] += Number(a.rows.slice(0, g.events.length).some(x => x > 0 && x < 6 || x === 8)); return; }
    const one = stock.get(i)!, two = other.get(i), s = one.wrong.length && two && !two.wrong.length ? two : one;
    if (s.wrong.length) { sums.wrong++; lines.push(...s.wrong); if (two) lines.push(...two.wrong.map(l => l + "\trepaired")); return; }
    if (!s.numbers.length) throw Error("a difference without a number: " + ids[i]);
    sums.listed++;
    if (s.unclear) sums["of these with a loss that only the owner shows"]++;
    if (s === two) { sums["of these only by the repaired Julia"]++; repairedOnly.push(ids[i] + "\t" + one.wrong[0]); }
    const name = s.numbers.sort().join("+");
    numbers[name] = (numbers[name] ?? 0) + 1;
  });
  write("wrong.tsv", ["program\twhere\twhat\tdefinition\trc2", ...lines].join("\n") + "\n");
  write("repaired.tsv", repairedOnly.join("\n") + "\n");
  if (set === "long") console.log("the definition gave up, by relays:", JSON.stringify(Object.fromEntries([...gave].sort((a, b) => a[0] - b[0]))));
  console.log(set, first, count, JSON.stringify({ ...sums, numbers }));
}

const phases: Record<string, () => unknown> = { predict, compare, settle, summary };
if (!phases[phase]) throw Error("predict, compare, settle or summary");
await phases[phase]();

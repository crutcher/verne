/** What the definition, Verne and Julia say of the same programs, and where one of them stands alone.

    bun three.ts WORK VERNE OUT [--count TABLE] [--cores 12] [--only PATTERN] [--limit 20]

WORK is a folder of yardstick.py: `in/`, `names.json`. TABLE is count.ts's table.tsv for its images, the definition's part. VERNE is the program `verne`.
Julia runs each program twice, since what differs between two runs says nothing. A prompt example (its id begins with D) becomes a script for Verne
and Julia (as_script.jl); the definition has read it as the prompt does, so the comparison of all three goes through Julia: each of the two is right or
wrong against its own run of Julia.

OUT/three.tsv has a row for each program: the definition's verdict, Verne's, and why. Verne's verdict:
  right     same stdout, same exit status, and the same error if it ends with one (its text, without the stack trace)
  stops     it says that it doesn't support something yet, and what it wrote until then is how Julia begins
  differs   anything else. These are the ones to look at.
Not compared: the time, the stack traces, warnings on stderr of programs that end well (they get a mark). */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const text = { type: "string" } as const;
const { positionals, values: opt } = parseArgs({ allowPositionals: true, options: {
  count: text, only: text, cores: { ...text, default: "12" }, limit: { ...text, default: "20" }, julia: { ...text, default: join(homedir(), ".local/opt/julia-1.14.0-rc2/bin/julia") } } });
if (positionals.length !== 3) { console.error(readFileSync(import.meta.path, "utf8").match(/^\/\*\*([\s\S]*?)\*\//)![1]!.trim()); process.exit(2); }
const [work, verne, out] = positionals.map(p => resolve(p)) as [string, string, string];
if (!existsSync(verne)) { console.error(`There is no ${verne}`); process.exit(2); }
for (const d of ["scripts", "julia", "verne", "room"]) mkdirSync(join(out, d), { recursive: true });
const names = JSON.parse(readFileSync(join(work, "names.json"), "utf8")) as Record<string, string>;
const ids = readdirSync(join(work, "in")).map(f => f.replace(/\.in$/, "")).filter(i => !opt.only || new RegExp(`^(?:${opt.only})$`).test(i)).sort();

type Ran = { status: number; out: string; err: string };
async function run(cmd: string[], cwd: string): Promise<Ran> {
  mkdirSync(cwd, { recursive: true });
  const p = Bun.spawn(["nice", "-n", "19", "timeout", opt.limit!, ...cmd], { cwd, stdin: "ignore", stdout: "pipe", stderr: "pipe", env: { ...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1" } });
  const [o, e, status] = await Promise.all([new Response(p.stdout).bytes(), new Response(p.stderr).bytes(), p.exited]);
  return { status, out: Buffer.from(o).toString("latin1"), err: Buffer.from(e).toString("latin1") };
}
const JULIA = [opt.julia!, "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];
/** The error without its trace, and without the place of the file. */
const error = (err: string) => (err.match(/^ERROR: ([\s\S]*?)(?=\nStacktrace:|\nin expression starting at|$(?![\s\S]))/m)?.[1] ?? "").replace(/^LoadError: /, "").trim();
const worldless = (x: string) => x.replace(/@world\((.*?), \d+:\d+\)/g, "@world($1, _)");
const clean = (x: string) => JSON.stringify(x.length > 160 ? x.slice(0, 160) + "..." : x);

function compare(v: Ran, a: Ran, b: Ran): [string, string] {
  if (a.status === 124) return ["no answer of Julia", ""];
  if (a.out !== b.out || a.status !== b.status) return ["chance", "two runs of Julia differ"];
  const refusal = v.err.match(/not supported by verne yet(?: \[(\w+)\])?.*/);
  if (refusal) return a.out.startsWith(v.out) ? ["stops", refusal[1] ?? refusal[0]] : ["differs", `before it stops it wrote ${clean(v.out)}, Julia ${clean(a.out)}`];
  if (v.status === 124) return ["too long", opt.limit + " s"];
  if (worldless(v.out) !== worldless(a.out)) {
    let k = 0;
    while (v.out[k] === a.out[k]) k++;
    const from = Math.max(0, k - 30);
    return ["differs", `stdout at ${k}: ${clean(v.out.slice(from, k + 60))}, Julia ${clean(a.out.slice(from, k + 60))}`];
  }
  if (v.status !== a.status) return ["differs", `status ${v.status}, Julia ${a.status}: ${clean(error(v.err) || v.err)}, Julia ${clean(error(a.err) || a.err)}`];
  if (error(v.err) !== error(a.err)) return ["differs", `error ${clean(error(v.err))}, Julia ${clean(error(a.err))}`];
  return ["right", a.status === 0 && v.err !== a.err ? "another stderr" : ""];
}

const definition = new Map<string, [string, string]>();
if (opt.count) for (const line of readFileSync(opt.count, "utf8").trim().split("\n")) {
  const c = line.split("\t");
  definition.set(c[0]!, [c[2]!, c.slice(4).join(" ").trim()]);
}
const rows: string[][] = [];
let next = 0;
await Promise.all(Array.from({ length: Number(opt.cores) }, async () => {
  while (next < ids.length) {
    const i = ids[next++]!, input = join(work, "in", i + ".in"), script = join(out, "scripts", i + ".jl"), room = join(out, "room", i);
    if (!existsSync(script)) {
      const made = i[0] === "D" ? await run([...JULIA, join(import.meta.dir, "as_script.jl"), input], room) : { out: readFileSync(input).toString("latin1"), status: 0, err: "" };
      if (made.status !== 0) { rows.push([i, names[i] ?? "", ...(definition.get(i) ?? ["not counted", ""]), "no script", clean(made.err)]); continue; }
      writeFileSync(script, Buffer.from(made.out, "latin1"));
    }
    const file = join(out, "julia", i + ".json");
    if (!existsSync(file)) writeFileSync(file, JSON.stringify([await run([...JULIA, script], room), await run([...JULIA, script], room)]));
    const [a, b] = JSON.parse(readFileSync(file, "utf8")) as [Ran, Ran], v = await run([verne, "--machine", script], room);
    writeFileSync(join(out, "verne", i + ".json"), JSON.stringify(v));
    rows.push([i, names[i] ?? "", ...(definition.get(i) ?? ["not counted", ""]), ...compare(v, a, b)]);
  }
}));
rows.sort((x, y) => x[0]! < y[0]! ? -1 : 1);
writeFileSync(join(out, "three.tsv"), [["id", "name", "definition", "why", "verne", "why"], ...rows].map(r => r.map(x => x.replace(/[\t\n\r]+/g, " ")).join("\t")).join("\n") + "\n");
const counts: Record<string, number> = {};
for (const r of rows) counts[`definition ${r[2]}, Verne ${r[4]}`] = (counts[`definition ${r[2]}, Verne ${r[4]}`] ?? 0) + 1;
for (const [k, n] of Object.entries(counts).sort((x, y) => y[1] - x[1])) console.log(String(n).padStart(5), k);

/** Turns Julia programs into checked theorems about their runs. The evaluator says what a run will do, a file states it, and `antt check`
    proves it by computing the whole run. The evaluator is only a guesser: a wrong guess is refused, and nothing that it says is trusted.

    bun prove.ts images DIR              the programs of a folder with C001Image.antt, RunC001.antt, ...
    bun prove.ts programs PATH [...]     Julia programs, as count.ts takes them. Needs Julia 1.14.0-rc1 and Python

    --out DIR          where the theorems, their table and AnTT's cache go. It has to be empty or new
    --definition SRC   the definition, as for count.ts
    --answers DIR      stored answers (ID.json, as count.ts writes them) instead of running the evaluator. Only with `images`
    --only IDS         such as C001,D00.* : each a pattern for the whole id
    --cores N          how many checks at once: 16 if nothing is said, or the caller's CPU quota
    --memory GB        for all checks together: 60
    --process GB       for one check: 20. A program that needs more is left out
    --limit SECONDS    for one check: 1800

It ends with 0; with 1 if a claim is refused or a program that the evaluator has right is left out; with 2 if nothing could be run. */
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync, appendFileSync, copyFileSync } from "node:fs";
import { setPriority } from "node:os";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { judge, read, wanted, type Said, type Wanted } from "./answer";
import { refusal } from "./core";
import { commit, copy } from "./definition";
import * as find from "./find";
import { cpus, gigabytes } from "./limits";

function fail(why: string): never { console.error(why); process.exit(2); }

// ---- What is asked
const { positionals: [mode, ...paths], values: opt } = (() => {
  try {
    const text = { type: "string" } as const;
    return parseArgs({ allowPositionals: true, options: { out: text, definition: text, answers: text, only: text, cores: text, memory: text, process: text, limit: text, help: { type: "boolean" } } });
  } catch (e) { return fail((e as Error).message); }
})();
const usage = readFileSync(import.meta.path, "utf8").match(/^\/\*\*([\s\S]*?)\*\//)![1]!.trim();
if (opt.help) { console.log(usage); process.exit(0); }
if (!["images", "programs"].includes(mode!) || !paths.length || (mode === "images" && paths.length > 1) || !opt.out) fail(usage);
if (mode === "programs" && opt.answers) fail("--answers goes with images only");
const atOnce = Number(opt.cores ?? Math.min(16, cpus().count)), together = Number(opt.memory ?? 60), each = Number(opt.process ?? 20), limit = Number(opt.limit ?? 1800);
if (![atOnce, together, each, limit].every(x => x > 0)) fail("Expected positive numbers for --cores, --memory, --process and --limit");
const out = resolve(opt.out), project = out + "/work/project", cache = out + "/work/antt", theorems = out + "/theorems";
if (existsSync(out) && readdirSync(out).length) fail(out + " isn't empty");
for (const d of [project + "/src", out + "/work/julia", cache, theorems]) mkdirSync(d, { recursive: true });
setPriority(19);
const running = new Set<number>();
process.on("exit", () => { for (const pid of running) try { process.kill(-pid, "SIGKILL"); } catch {} });
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => process.exit(130));
const given = resolve(opt.definition ?? import.meta.dir + "/../definition");
const definition = [given, given + "/src"].find(d => existsSync(d + "/State.antt")) ?? fail("No State.antt in " + given + " or its src/");
const antt = find.antt();

// ---- The guesses: stored, or count.ts's
let images = resolve(paths[0]!), answers = opt.answers && resolve(opt.answers);
if (!answers) {
  const guess = out + "/guess", more = [...(opt.only ? ["--only", opt.only] : []), "--definition", given, "--cores", String(Math.min(atOnce, 12))];
  const p = Bun.spawnSync([process.execPath, import.meta.dir + "/count.ts", mode!, ...paths.map(p => resolve(p)), "--out", guess, ...more, ...(mode === "programs" ? ["--keep"] : [])], { stdout: "inherit", stderr: "inherit" });
  if (p.exitCode === 2 || !existsSync(guess + "/table.tsv")) fail("count.ts gave no answers");
  answers = guess + "/answers";
  if (mode === "programs") images = guess + "/work/project/src";
}
if (!existsSync(images) || !existsSync(answers)) fail("There is no " + (existsSync(images) ? answers : images));

// ---- The claims
type Claim = { id: string; module: string; name: string; moves: number };
type Row = Claim & { seconds: number; cpu: number; gb: number; verdict: "proved" | "refused" | "left out"; reason: string };
let unclaimed = 0;
const rows: Row[] = [], claims: Claim[] = [], wantedIds = opt.only?.split(",").map(p => RegExp("^(?:" + p + ")$"));
const leftOut = (id: string, name: string, moves: number, reason: string) =>
  rows.push({ id, module: "", name, moves, seconds: 0, cpu: 0, gb: 0, verdict: "left out", reason });

/** Bytes as AnTT writes them: as a string if they are one, else as a list of numbers. */
function bytes(b: Buffer) {
  const s = b.toString();
  // AnTT takes no other space than the plain one in a source file, so what has such a character or a control character is written as numbers
  if (Buffer.from(s).equals(b) && !/(?![ \n\t\r])[\p{White_Space}\p{C}]/u.test(s))
    return 'bytes "' + s.replace(/[\\"\n\t\r]/g, c => "\\" + ({ "\n": "n", "\t": "t", "\r": "r" }[c] ?? c)) + '"';
  return "(" + [...b, "[]"].join(" ∷ ") + ")";
}
/** How the run ends, as far as the host sees. Of an exception it's the type's name, which is read off what the image expects: a claim with a wrong name is refused. */
function ending(s: Said, row: string) {
  const exits = s.end.match(/^some \(exits (\d+)\)$/);
  if (exits) return "left " + exits[1];
  if (s.end.startsWith("some (returned ")) return "came_back";
  if (!s.end.startsWith("some (uncaught ")) throw Error("No ending to claim: " + s.end.slice(0, 80));
  const thrown = row.match(/^\s*\([^,]*,\s*(sym\b|(?:struct|bits|ref) (?:\(named )?([^\s()]+))/);
  if (!thrown) throw Error("The image doesn't say the exception's type");
  return "fell (" + bytes(Buffer.from(thrown[2]?.replace(/′$/, "").replace(/^'(.*)'$/, "$1") ?? "Symbol")) + ")";
}

const imports = new Set<string>();
for (const file of readdirSync(images).sort()) {
  const image = file.match(/^Run(\w+)\.antt$/)?.[1], from = images + "/" + image + "Image.antt";
  if (!image || !existsSync(from)) continue;
  const run = readFileSync(images + "/" + file, "utf8"), found = [...run.matchAll(/^abbrev pub (answer|(?:calls|throws|leavers)_\d+) : Report$/gm)].map(m => m[1]!);
  let text: string | undefined, linked = false;
  for (const term of found) {
    text ??= readFileSync(from, "utf8");
    // as count.ts names them: compare.py puts 20 functions in an image
    const want: Wanted = wanted(run, text, term);
    const id = term === "answer" ? image : image.replace(/\d+$/, "") + "." + (want.note.match(/^[tx]\d+/)?.[0] ?? image + "." + term);
    if (wantedIds && !wantedIds.some(p => p.test(id))) continue;
    const [, list, index] = run.match(new RegExp("^" + term + " = report \\w+ \\(nth (\\w+) (\\d+)\\)", "m"))!;
    try {
      if (!existsSync(answers + "/" + id + ".json")) { leftOut(id, want.note, 0, "no answer to state: the evaluator gave none"); continue; }
      const said = read(JSON.parse(readFileSync(answers + "/" + id + ".json", "utf8")).out), j = judge(said, want);
      if (j.verdict !== "right") { unclaimed++; continue; }
      const row = text.slice(text.indexOf("\n" + list + " = [")).split(/\n(?=  \()/)[Number(index) + 1]!;
      const module = "Thm" + id.replace(/\W/g, "_"), fn = list === "leavers" ? "leaver" : "program";
      const source = `-- ${id}${want.note ? ": " + want.note.replace(/\s+/g, " ") : ""}. Over after ${j.moves} moves.
from Prim.Native.Nat use ℕ
from std.List use [], ◌∷◌
from std.Path use ap, refl, ◌∙◌, ◌≡◌
from text.TextBytes use bytes
from julia.Meaning use ended, fell, came_back, left
from julia.State use State
from julia.Rows use Judge
from julia.Run use booted
from julia.Lists use nth
from julia.Driven use drive
from many.Claim use judge, host, shows, quick_is, ${fn}
from many.${image}Image use image, ${list}, without_method, exclusions

abbrev ours : Judge
ours = judge image without_method exclusions

-- the program's first state
abbrev first : State
first = booted image (${fn} (nth ${list} ${index})) []

pub ran : shows (drive ours host ${j.moves} ([], first))
    ≡ (ended ${/^(came_back)$/.test(ending(said, row)) ? "came_back" : "(" + ending(said, row) + ")"}, ${bytes(said.out)}, ${bytes(said.err)})
ran = ap shows (quick_is ours ${j.moves} 0 [] first refl) ∙ refl
`;
      writeFileSync(theorems + "/" + module + ".antt", source);
      copyFileSync(theorems + "/" + module + ".antt", project + "/src/" + module + ".antt");
      if (!linked) {
        linked = true;
        symlinkSync(realpathSync(from), project + "/src/" + image + "Image.antt");
        appendFileSync(project + "/src/Lib.antt", "pub mod " + image + "Image\n");
        for (const m of text.matchAll(/^(?:from|use) julia\.(\w+)/gm)) imports.add(m[1]!);
      }
      appendFileSync(project + "/src/Lib.antt", "pub mod " + module + "\n");
      claims.push({ id, module, name: want.note, moves: j.moves });
    } catch (e) { leftOut(id, want.note, 0, (e as Error).message.replace(/\s+/g, " ").slice(0, 300)); }
  }
}
if (!claims.length) fail("Nothing to prove in " + images);

// ---- The project, and the definition checked once before all start
const sum = copy(definition, out + "/work/julia/src"), at = commit(definition);
writeFileSync(out + "/work/julia/antt-project.json", find.project("julia"));
writeFileSync(project + "/antt-project.json", find.project("many", { julia: out + "/work/julia" }));
copyFileSync(import.meta.dir + "/theorem/Claim.antt", project + "/src/Claim.antt");
writeFileSync(project + "/src/Warm.antt", [...imports].map(m => "use julia." + m + " as " + m + "\n").join("") + "use many.Claim as Claim\nuse text.TextBytes as TB\n");
appendFileSync(project + "/src/Lib.antt", "pub mod Claim\npub mod Warm\n");
const flags = ["-j", "1", "--step-limit", "1000000000000000", "--memory-limit", each + "GiB", "--process-memory", each + "GiB"];
const env = { ...process.env, ANTT_CACHE_DIR: cache };
const warm = Bun.spawnSync([antt, "check", ...flags, "src/Warm.antt"], { cwd: project, env, stdout: "pipe", stderr: "pipe" });
if (!warm.success) fail("The definition doesn't check:\n" + refusal(warm.stdout.toString() + warm.stderr.toString()));
console.log("definition " + sum + (at && ", " + at) + "\n" + claims.length + " claims, " + atOnce + " at once, " + together + " GB together");

// ---- The checks. What one may take is reckoned from its moves (17 to 25 KB a move). The longest run alone, at the end
const need = (c: Claim) => Math.min(each, 0.4 + c.moves * 25e-6), alone = (c: Claim) => need(c) > Math.min(10, together / 4);
async function check(c: Claim) {
  const timing = out + "/work/" + c.module + ".time", begin = performance.now();
  const p = Bun.spawn(["/usr/bin/time", "-o", timing, "-f", "%e %U %S %M", "timeout", String(limit), antt, "check", ...flags, "src/" + c.module + ".antt"],
    { cwd: project, env, stdout: "pipe", stderr: "pipe", detached: true });
  running.add(p.pid);
  const [o, e] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  const code = await p.exited, said = o + e;
  running.delete(p.pid);
  const [, user, system, kb] = readFileSync(timing, "utf8").trim().split("\n").at(-1)!.split(" ").map(Number);
  const proved = code === 0 && /\b[1-9]\d* declaration\(s\) admitted, 0 rejected, 0 with holes/.test(said);
  const reason = proved ? "" : code === 124 ? "over " + limit + " s" : (refusal(said) || "antt ended with " + (p.signalCode ?? code)).replaceAll(project + "/", "");
  const atLimit = code !== 1 || /ResourceLimit|memory/i.test(reason);
  rows.push({ ...c, seconds: (performance.now() - begin) / 1000, cpu: user! + system!, gb: kb! / 2 ** 20, verdict: proved ? "proved" : atLimit ? "left out" : "refused", reason });
  if (!proved) console.log(c.id + " " + rows.at(-1)!.verdict + ": " + reason);
}
const begin = performance.now();
const queue = claims.filter(c => !alone(c)).sort((a, b) => b.moves - a.moves), last = claims.filter(alone).sort((a, b) => a.moves - b.moves);
let held = 0;
const going = new Set<Promise<void>>();
const progress = setInterval(() => console.log("... " + rows.length + " done, " + Math.round((performance.now() - begin) / 1000) + " s, " + held.toFixed(0) + " GB reckoned"), 60_000);
while (queue.length || going.size) {
  // the longest that fits goes next
  const i = going.size < atOnce ? queue.findIndex(c => !going.size || (held + need(c) <= together && gigabytes().free > need(c) + 4)) : -1;
  if (i < 0) { await Promise.race(going); continue; }
  const c = queue.splice(i, 1)[0]!;
  held += need(c);
  const task: Promise<void> = check(c).finally(() => { held -= need(c); going.delete(task); });
  going.add(task);
}
for (const c of last) await check(c);
clearInterval(progress);

// ---- The table
rows.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
writeFileSync(out + "/table.tsv", "id\tname\tmoves\tseconds\tcpu_seconds\tpeak_gb\tverdict\treason\n" + rows.map(r =>
  [r.id, r.name.replace(/\s+/g, " "), r.moves || "", r.seconds.toFixed(2), r.cpu.toFixed(2), r.gb.toFixed(3), r.verdict, r.reason.replace(/\s+/g, " ")].join("\t")).join("\n") + "\n");
const count = (v: Row["verdict"]) => rows.filter(r => r.verdict === v).length, most = (k: "seconds" | "gb") => rows.reduce((a, b) => b[k] > a[k] ? b : a);
const summary = ["definition " + sum + (at && ", " + at),
  count("proved") + " proved, " + count("refused") + " refused, " + count("left out") + " left out, in " + Math.round((performance.now() - begin) / 1000) + " s",
  Math.round(rows.reduce((s, r) => s + r.cpu, 0)) + " s of CPU, " + rows.reduce((s, r) => s + (r.verdict === "proved" ? r.moves : 0), 0) + " moves proved",
  "longest " + most("seconds").id + " " + most("seconds").seconds.toFixed(1) + " s, largest " + most("gb").id + " " + most("gb").gb.toFixed(2) + " GB",
  unclaimed + " programs have an answer that isn't `right`, and nothing is claimed of them",
  ...rows.filter(r => r.verdict !== "proved").map(r => "  " + r.verdict + " " + r.id + ": " + r.reason)].join("\n") + "\n";
writeFileSync(out + "/summary.txt", summary);
console.log(summary + "in " + out + ": table.tsv, theorems/, summary.txt");
process.exit(count("refused") || count("left out") ? 1 : 0);

/** Did a change of the definition break or repair anything? Runs many programs on a definition, with the evaluator, and compares.

    bun count.ts images DIR              the programs of a folder with C001Image.antt, RunC001.antt, ...
    bun count.ts programs PATH [...]     Julia programs: a file with t001(), t002(), ... as definition/tools/compare.py takes it,
                                         a whole script, or a folder of them. Needs Julia 1.14.0-rc1 and Python

    --rc1 DIR          direct runs (ID.json) for images, overriding the rc1/ beside the images or project
    --definition SRC   the definition: a folder with State.antt and so on, or one with src/. If nothing is said, the one beside this folder
    --replace DIR      with images: a second folder of images. Each of its programs runs in place of the one with the same id in the first,
                       and it stops if that id has another name there
    --against WHAT     a table.tsv, a folder with the checker's answers (ID.json), or the folder of an earlier count: says what changed.
                       Programs are found there by name, since their numbers shift when tests are added
    --only IDS         such as C001,D00.* : each a pattern for the whole id
    --cores N | A-B    how many programs at once, or on which cores. If nothing is said: 12, or fewer if the caller's CPU quota is smaller.
                       In any case no more than one for each 2 GB of memory that the caller may still take
    --limit SECONDS    for one program, 300 if nothing is said
    --out DIR          where the table and the answers go
    --resume           goes on with a count that was stopped in --out DIR: same definition and same images. Every answer is written to
                       DIR/rows.jsonl as soon as it's known
    --keep             leaves the work folder there too

It ends with 0; with 1 if --against shows something worse, or a program has no answer; with 2 if nothing could be run. README.md has the rest. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, setPriority } from "node:os";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { read, wanted } from "./answer";
import type { Job, Row } from "./batch";
import { refusal, type Program } from "./core";
import { collection, compareDirect, reference } from "./direct";
import { commit, copy } from "./definition";
import * as find from "./find";
import { cpus, gigabytes } from "./limits";
import { groups, images, type Images } from "./programs";

const SIZE = 8, ROOM = 2;     // programs in a batch; gigabytes that have to be free for each program that runs
const SKIPPED = new Map([["run/many_methods", "the checker has no answer for it either, after 41 minutes with 34 GB"]]);

function fail(why: string): never { console.error(why); process.exit(2); }
const say = (s: string) => { console.log(s); summary += s + "\n"; };
let summary = "";
const clean = (s: string) => s.replace(/[\t\n\r]+/g, " ");

// ---- What is asked
const { positionals: [mode, ...paths], values: opt } = (() => {
  try {
    const text = { type: "string" } as const, flag = { type: "boolean" } as const;
    return parseArgs({ allowPositionals: true, options: { rc1: text, definition: text, against: text, replace: text, only: text, cores: text, limit: text, out: text, keep: flag, resume: flag, help: flag } });
  } catch (e) { return fail((e as Error).message); }
})();
const usage = readFileSync(import.meta.path, "utf8").match(/^\/\*\*([\s\S]*?)\*\//)![1]!.trim();
if (opt.help) { console.log(usage); process.exit(0); }
if (!["images", "programs"].includes(mode!) || !paths.length || (mode === "images" && paths.length > 1)) fail(usage);
if (opt.rc1 && (mode !== "images" || !existsSync(opt.rc1) || !statSync(opt.rc1).isDirectory())) fail("--rc1 requires images and a directory");
if (opt.replace !== undefined && mode !== "images") fail("--replace goes with images only");
for (const path of [...paths, ...(opt.replace === undefined ? [] : [opt.replace])]) if (!existsSync(path)) fail("There is no " + path);
const limit = Number(opt.limit ?? 300), [first, last] = (opt.cores ?? "").split("-").map(Number);
if (!(limit > 0) || (opt.cores !== undefined && !/^([1-9]\d*|\d+-\d+)$/.test(opt.cores)) || last! < first!) fail("Expected --limit SECONDS, and --cores N or A-B");
const wantedIds = opt.only?.split(",").map(p => RegExp("^(?:" + p + ")$"));
const wants = (id: string) => !wantedIds || wantedIds.some(p => p.test(id));

const given = resolve(opt.definition ?? import.meta.dir + "/../definition");
const definition = [given, given + "/src"].find(d => existsSync(d + "/State.antt")) ?? fail("No State.antt in " + given + " or its src/");
const exporter = [given, dirname(definition)].find(d => existsSync(d + "/tools/export.jl") && existsSync(d + "/src"));
const against = opt.against && resolve(opt.against);
if (against && !existsSync(against)) fail("There is no " + against);

const cores = last === undefined ? undefined : Array.from({ length: last - first! + 1 }, (_, i) => first! + i);
const [atOnce, because] = (() => {
  const cpu = cpus(), { free, capped } = gigabytes(), fit = Math.max(1, Math.floor(free / ROOM));
  const asked = opt.cores ? cores?.length ?? first! : Math.min(12, cpu.count);
  if (fit < asked) return [fit, "as " + free.toFixed(1) + " GB are free" + (capped ? " under the caller's memory limit" : "") + ", and each may need " + ROOM];
  return [asked, opt.cores ? "as asked" : asked === 12 ? "the default" : cpu.quota ? "the caller's CPU quota" : "all cores"];
})();
setPriority(19);              // and so for all that it starts

const [antt, bin] = (() => { try { return [find.antt(), find.evaluator()]; } catch (e) { return fail((e as Error).message); } })();
const home = resolve(process.env.EVAL_WORK ?? (process.env.XDG_CACHE_HOME ?? homedir() + "/.cache") + "/verne-evaluator");
const out = resolve(opt.out ?? home + "/counts/" + new Date().toISOString().replace(/\..*/, "").replace(/[:T]/g, "-") + "-" + process.pid);
const work = out + "/work", project = work + "/project", cache = home + "/antt", answers = out + "/answers";
const journal = out + "/rows.jsonl";
if (opt.resume ? !existsSync(journal) : existsSync(out) && readdirSync(out).length) fail(opt.resume ? "There is no " + journal : out + " isn't empty");
if (opt.resume && existsSync(out + "/table.tsv")) fail(out + " is finished");
if (opt.resume) rmSync(work, { recursive: true, force: true });
process.on("exit", () => {
  for (const pid of groups) try { process.kill(-pid, "SIGKILL"); } catch {}
  if (!opt.keep) rmSync(work, { recursive: true, force: true });
  if (!existsSync(out + "/table.tsv")) rmSync(answers, { recursive: true, force: true });
});
for (const d of [project + "/src", cache, answers]) mkdirSync(d, { recursive: true });
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => process.exit(130));
process.umask(0o022);  // new files are rw-r--r--, as julia.Host says
const begin = performance.now(), seconds = () => Math.round((performance.now() - begin) / 1000);

// ---- The definition: a copy, so that it may be edited meanwhile
const sum = copy(definition, project + "/julia/src"), at = commit(definition);
say("definition " + sum + ", " + definition + (at && ", " + at));

// Rows are kept only for the same definition, and each only for the same image
const [title, ...kept] = opt.resume ? readFileSync(journal, "utf8").split("\n").slice(0, -1) : [];
if (opt.resume && title !== sum) fail(journal + " belongs to definition " + title);
writeFileSync(journal, [sum, ...kept].join("\n") + "\n");  // without a line that was cut off

// ---- The programs
type Line = { id: string; name: string; verdict: string; moves: string; reason: string };
const lines = new Map<string, Line>(), names = new Map<string, string>(), programs: Program[] = [];
const rc1 = new Map<string, string>(), sizes = new Map<string, number>(), stamps = new Map<string, string>();
const none = (id: string, verdict: string, reason: string) => lines.set(id, { id, name: names.get(id) ?? "", verdict, moves: "", reason });

/** What each id is, from the names.json in a folder or beside it. The numbers are given in the order of collection, so only the name says which program it is. */
function namesOf(folder: string) {
  const known = collection(folder).map(d => d + "/names.json").find(f => existsSync(f));
  return new Map(known ? Object.entries(JSON.parse(readFileSync(known, "utf8")) as Record<string, string>) : []);
}
const imagesIn = (folder: string) => readdirSync(folder).sort().flatMap(file => {
  const image = file.match(/^Run(\w+)\.antt$/)?.[1];
  return image && existsSync(folder + "/" + image + "Image.antt") ? [image] : [];
});

let made: Images[];
const replaced = new Map<string, string>();       // an image, and the folder that it comes from instead
if (mode === "images") {
  const folder = resolve(paths[0]!), known = namesOf(folder);
  if (opt.rc1) {
    for (const [id, name] of namesOf(resolve(opt.rc1))) {
      if (known.has(id) && name !== known.get(id)) fail(id + " has another name in the rc1 collection");
    }
  }
  made = [{ folder, names: known, left: [] }];
  if (opt.replace !== undefined) {
    const second = resolve(opt.replace), theirs = namesOf(second), here = new Set(imagesIn(folder)), all = imagesIn(second);
    if (!all.length) fail("No images in " + second);
    for (const image of all) {
      const [a, b] = [known.get(image), theirs.get(image)];
      if (!here.has(image)) fail(image + (b ? " (" + b + ")" : "") + " of " + second + " replaces nothing: " + folder + " has no such image");
      if (a !== undefined && b !== undefined && a !== b) fail(image + " is " + a + " in " + folder + ", but " + b + " in " + second + ": the numbers have shifted, so nothing was run");
      replaced.set(image, second);
    }
    // A collection may have refreshed more direct runs than images.
    for (const [id, name] of theirs) {
      if (!opt.rc1 && known.has(id) && name !== known.get(id) && reference(collection(second).map(d => d + "/rc1"), id))
        fail(id + " has another name in the replacement reference collection");
    }
    say(all.length + " images of " + folder + " replaced by those of " + second + (all.every(i => known.has(i) && theirs.has(i)) ? "" : ", by number alone: there are no names to compare"));
  }
} else try {
  made = await images(paths, work + "/export", exporter, atOnce);
  console.log("exported in " + seconds() + " s");
} catch (e) { fail((e as Error).message); }

const modules = ["Batch"];
for (const set of made) {
  const dirs = set.rc1 ? [set.rc1] : opt.rc1 ? [resolve(opt.rc1)] :
    [...(opt.replace ? [resolve(opt.replace)] : []), set.folder].flatMap(d => collection(d).map(root => root + "/rc1"));
  for (const [id, name] of set.names) names.set(id, name);
  for (const [id, why] of set.left) if (wants(id)) none(id, "not wrapped", why);
  for (const image of imagesIn(set.folder)) {
    const folder = replaced.get(image) ?? set.folder, file = "Run" + image + ".antt", from = folder + "/" + image + "Image.antt";
    const run = readFileSync(folder + "/" + file, "utf8"), terms = [...run.matchAll(/^abbrev pub (answer|(?:calls|throws|leavers)_\d+) : Report$/gm)].map(m => m[1]!);
    // compare.py puts 20 functions in an image, so ManyRows2 has t021() to t040(): they are ManyRows.t021 and so on
    const text = terms[0] === "answer" ? "" : readFileSync(from, "utf8"), called = (term: string) => wanted(run, text, term).note.match(/^[tx]\d+/)?.[0];
    const mine: Program[] = terms.map(term => ({ id: term === "answer" ? image : image.replace(/\d+$/, "") + "." + (called(term) ?? image + "." + term), image, term })).filter(p => wants(p.id));
    const chosen = mine.filter(p => {
      // A historical runner may ask the old judge even when compiled against the new definition.
      if (existsSync(definition + "/Rivals.antt") && !run.includes("checked image.defs without_method exclusions"))
        none(p.id, "not wrapped", "this runner predates the method guard, export the image again");
      const why = SKIPPED.get(names.get(p.id) ?? "");
      if (why && !opt.only?.split(",").includes(p.id)) none(p.id, "skipped", why);
      return !lines.has(p.id);
    });
    if (!chosen.length) continue;
    // compare.py's runner keeps to itself what a program wrote if it's right. Here it's always shown
    writeFileSync(project + "/src/" + file, run.replace("(1, n, none, [], [])", "(1, n, some x, all_said o [], all_said e [])"));
    symlinkSync(from, project + "/src/" + image + "Image.antt");
    modules.push(image + "Image", "Run" + image);
    for (const p of chosen) {
      if (sizes.has(p.id)) fail("Two programs are called " + p.id);
      programs.push(p);
      sizes.set(p.id, statSync(from).size);
      stamps.set(p.id, statSync(from).size + ":" + statSync(from).mtimeMs);
      const direct = reference(dirs, p.id);
      if (direct) rc1.set(p.id, direct);
    }
  }
}
function writeTable(sorted: Line[]) {
  writeFileSync(out + "/table.tsv", sorted.map(l => [l.id, clean(l.name), l.verdict, l.moves, clean(l.reason)].join("\t") + "\n").join(""));
}
if (!programs.length) {
  if (!lines.size) fail("Nothing to run in " + paths.join(" "));
  writeTable([...lines.values()]);
  for (const l of lines.values()) say(l.id + " " + l.name + " " + l.verdict + " " + l.reason);
  writeFileSync(out + "/summary.txt", summary);
  process.exit(2);
}

// ---- What it's compared with
const table = new Map<string, Line>(), stored = against && statSync(against).isDirectory()
  ? [against + "/answers", against].find(d => existsSync(d) && readdirSync(d).some(f => f.endsWith(".json"))) ?? fail("No answers in " + against) : undefined;
if (against && !stored) for (const row of readFileSync(against, "utf8").split("\n").filter(Boolean)) {
  const [id, name, verdict, moves, reason] = row.split("\t") as [string, string, string, string, string];
  table.set(id, { id, name, verdict, moves, reason });
}

// By name, if both sides have names. `known` has the names there, by number
const known = stored && !existsSync(against + "/table.tsv") ? namesOf(against!) : new Map<string, string>();
for (const row of stored && existsSync(against + "/table.tsv") ? readFileSync(against + "/table.tsv", "utf8").split("\n").filter(Boolean) : [])
  known.set(row.split("\t")[0]!, row.split("\t")[1]!);
for (const l of table.values()) known.set(l.id, l.name);
const numbers = Map.groupBy([...known.keys()], id => known.get(id)!), blind: string[] = [], moved: string[] = [], absent: string[] = [], there = new Map<string, string | undefined>();
for (const { id } of against ? programs : []) {
  const name = names.get(id), old = known.get(id);
  // ManyRows.t021 says itself what it is. A number without a name on one of the two sides doesn't, and then there is only the number
  if (name === undefined || name === id || !known.size || name === old) {
    there.set(id, id);
    if (/^[A-Z]\d+$/.test(id) && name !== old) blind.push(id);
    continue;
  }
  const found = numbers.get(clean(name)) ?? [];
  if (found.length > 1) fail(name + " (" + id + ") is the name of several programs in " + against + ": " + found.join(", "));
  there.set(id, found[0]);
  if (found.length) moved.push(id + " " + name + " is " + found[0] + " there"); else absent.push(id + " " + name + (old ? ", and " + id + " is " + old + " there" : ""));
}
if (blind.length) say(blind.length + " programs are compared by number alone, since " + (known.size ? "the images come without names" : against + " has no names") + ". If tests were added in between, the numbers name other programs");

// ---- The definition is checked once before all start: what the first program uses of it, and all use the same
writeFileSync(project + "/julia/antt-project.json", find.project("julia"));
writeFileSync(project + "/antt-project.json", find.project("many", { julia: project + "/julia" }));
const used = ["Run" + programs[0]!.image, programs[0]!.image + "Image"]
  .flatMap(m => [...readFileSync(project + "/src/" + m + ".antt", "utf8").matchAll(/^(?:from|use) julia\.(\w+)/gm)].map(x => x[1]!));
writeFileSync(project + "/src/Definition.antt", [...new Set(used)].map(m => "use julia." + m + " as " + m + "\n").join(""));

// The longest first, and dealt like cards, so that no core is left with several of them at the end
const cost = (p: Program) => Number(table.get(there.get(p.id) ?? "")?.moves || 0) || sizes.get(p.id)! / 10;
programs.sort((a, b) => cost(b) - cost(a));
const rows = new Map<string, Row>();
for (const line of kept) {
  const { image, ...row } = JSON.parse(line) as Row & { image: string };
  if (stamps.get(row.id) === image) rows.set(row.id, row);
}
if (opt.resume) say(rows.size + " answers kept from before");
const left = programs.filter(p => !rows.has(p.id));
const batches: Program[][] = Array.from({ length: Math.ceil(left.length / Math.min(SIZE, Math.max(1, Math.ceil(left.length / atOnce)))) }, () => []);
left.forEach((p, i) => batches[i % batches.length]!.push(p));
writeFileSync(project + "/src/Lib.antt", ["Definition", ...modules, ...batches.map((_, i) => "Batch" + i)].map(m => "pub mod " + m + "\n").join(""));

const checked = Bun.spawnSync([antt, "check", "-j", String(Math.min(8, atOnce)), "src/Definition.antt"], { cwd: project, env: { ...process.env, ANTT_CACHE_DIR: cache }, stdout: "pipe", stderr: "pipe" });
if (!checked.success) fail("The definition doesn't check, so nothing was run:\n" + refusal(checked.stdout.toString() + checked.stderr.toString()).replaceAll(project + "/", ""));
console.log(programs.length + " programs, " + atOnce + " at once (" + because + ")" + (opt.keep ? ", in " + work : ""));

// ---- Run them
let running = 0;
async function batch(programs: Program[], i: number, core?: number) {
  const job: Job = { antt, bin, project, cache, limit, there: stored && Object.fromEntries(programs.flatMap(p => there.has(p.id) && there.get(p.id) ? [[p.id, stored + "/" + there.get(p.id) + ".json"]] : [])), batch: "Batch" + i, folder: work + "/batch" + i, programs };
  writeFileSync(work + "/job" + i + ".json", JSON.stringify(job));
  const p = Bun.spawn([...(core === undefined ? [] : ["taskset", "-c", String(core)]), process.execPath, "--smol", import.meta.dir + "/batch.ts", work + "/job" + i + ".json"], { stdout: "pipe", stderr: "pipe", detached: true });
  groups.add(p.pid);
  const err = new Response(p.stderr).text();
  let rest = "";
  for await (const chunk of p.stdout.pipeThrough(new TextDecoderStream())) {
    const parts = (rest + chunk).split("\n");
    rest = parts.pop()!;
    for (const part of parts) { const row: Row = JSON.parse(part); rows.set(row.id, row); appendFileSync(journal, JSON.stringify({ ...row, image: stamps.get(row.id) }) + "\n"); }
  }
  await p.exited;
  groups.delete(p.pid);
  const why = (await err).trim().slice(-300).replace(/\s+/g, " ");
  for (const { id } of programs) if (!rows.has(id)) rows.set(id, { id, note: "", failed: "the batch ended with " + (p.signalCode ?? p.exitCode) + " " + why, ns: 0 });
}
const progress = setInterval(() => console.log("... " + rows.size + " of " + programs.length + ", " + seconds() + " s"), 30_000);
let next = 0;
await Promise.all(Array.from({ length: Math.min(atOnce, batches.length) }, async (_, k) => {
  while (next < batches.length) {
    if (running && gigabytes().free < ROOM) { await Bun.sleep(2000); continue; }
    const i = next++;
    running++;
    await batch(batches[i]!, i, cores?.[k]);
    running--;
  }
}));
clearInterval(progress);

// ---- The table
for (const { id, note, now, failed } of rows.values()) {
  if (!names.has(id)) names.set(id, table.get(id)?.name || note);
  if (!now) { none(id, "no answer", failed!); continue; }
  const s = read(now.said), { out, err } = s;
  const { verdict, reason } = compareDirect(now, s, rc1.get(id));
  lines.set(id, { id, name: names.get(id)!, verdict, moves: String(now.moves), reason });
  writeFileSync(answers + "/" + id + ".json", JSON.stringify({ out: now.said + "\n", stdout: out.toString(), stderr: err.toString() }));
}
const sorted = [...lines.values()].sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
writeTable(sorted);

const tally = new Map<string, number>();
for (const l of sorted) tally.set(l.verdict, (tally.get(l.verdict) ?? 0) + 1);
say(rows.size + " programs in " + seconds() + " s: " + [...tally].sort((a, b) => b[1] - a[1]).map(([v, n]) => n + " " + v).join(", "));
const show = (title: string, all: string[], most = 40) => {
  if (!all.length) return;
  say(title + ", " + all.length + ":");
  for (const x of all.slice(0, most)) say("  " + x.slice(0, 260));
  if (all.length > most) say("  and " + (all.length - most) + " more");
};
const label = (l: Line) => l.id + (l.name ? " " + clean(l.name).slice(0, 80) : "");
show("skipped", sorted.filter(l => l.verdict === "skipped").map(l => label(l) + ": " + l.reason));
show("without an image", sorted.filter(l => l.verdict === "not wrapped").map(l => label(l) + ": " + l.reason), 10);

// ---- What changed. The yardstick's table has verdicts that only its own comparison with rc1 and reading by hand can give.
// `on purpose` goes with any answer, and a wrapping difference counts as a difference
const RANK: Record<string, number> = { "not compared": 1, chance: 1, "no answer": -1, differs: 0, missing: 0, "too long": 1, stops: 2, right: 3 };
function meant(l: Line, mine: string) {
  if (l.verdict === "wrapping") return "differs";
  if (l.verdict === "on purpose") return mine === "no answer" ? "differs" : mine;
  if (l.verdict === "too long" && !l.moves) return "no answer";
  return l.verdict;
}
let worse = 0;
if (against) {
  const kinds = { same: [] as string[], better: [] as string[], worse: [] as string[], moves: [] as string[], otherwise: [] as string[], fresh: [] as string[] };
  for (const { id, now, there: before } of rows.values()) {
    const l = lines.get(id)!, mine = l.verdict;
    let old: string, moves: string, reason: string, equal: boolean;
    if (stored) {
      if (!before) { kinds.fresh.push(label(l) + ": " + l.verdict); continue; }
      const prior = compareDirect(before, read(before.said), rc1.get(id));
      [old, moves, reason, equal] = [prior.verdict, String(before.moves), prior.reason, before.said === now?.said];
    } else {
      const row = table.get(there.get(id) ?? "");
      const was = row && meant(row, mine);
      if (!was || !(was in RANK) || was === "no answer") { kinds.fresh.push(label(l) + ": " + l.verdict); continue; }
      [old, moves, reason, equal] = [was, row.moves, row.reason, true];
    }
    const text = label(l) + ": ";
    if (mine !== old) kinds[RANK[mine]! > RANK[old]! ? "better" : "worse"].push(text + old + " -> " + mine + (l.reason || reason ? " (" + (l.reason || "it was: " + reason) + ")" : "") + (now ? ", " + moves + " -> " + l.moves + " moves" : ""));
    else if (!now) kinds.same.push(text);
    else if (moves !== l.moves) kinds.moves.push(text + old + (reason && reason !== l.reason ? " (" + reason + " -> " + l.reason + ")" : "") + ", " + moves + " -> " + l.moves + " moves");
    else if (!equal) kinds.otherwise.push(text + old + ", as before, " + l.reason + "; it was: " + reason);
    else kinds.same.push(text);
  }
  worse = kinds.worse.length;
  const before = existsSync(against + "/summary.txt") ? readFileSync(against + "/summary.txt", "utf8").match(/^definition (\w+)/)?.[1] : undefined;
  say("against " + against + (before ? before === sum ? ", which ran the same definition" : ", which ran definition " + before : "") + ": " + kinds.same.length + " the same, " + kinds.better.length + " better, " + worse + " worse, " + kinds.moves.length
    + " with another number of moves, " + kinds.otherwise.length + " that write or end otherwise with the same verdict and moves, " + kinds.fresh.length + " that had no answer there");
  show("with another number there", moved, 10);
  show("not there under their name", absent, 10);
  show("worse", kinds.worse);
  show("better", kinds.better);
  show("another number of moves", kinds.moves);
  show("otherwise", kinds.otherwise);
  show("without an answer there", kinds.fresh);
  writeFileSync(out + "/changes.tsv", (["worse", "better", "moves", "otherwise", "fresh"] as const).flatMap(k => kinds[k].map(x => k + "\t" + x + "\n")).join(""));
} else show("no answer", sorted.filter(l => l.verdict === "no answer").map(l => label(l) + ": " + l.reason));
const all = [...rows.values()], ns = all.reduce((s, r) => s + r.ns, 0) / 1e9;
say(Math.round(ns) + " s of evaluating, the longest " + (all.sort((a, b) => b.ns - a.ns)[0]!.ns / 1e9).toFixed(0) + " s (" + all[0]!.id + ")");
console.log("in " + out + ": table.tsv, answers/" + (against ? ", changes.tsv" : "") + ", summary.txt");
writeFileSync(out + "/summary.txt", summary);
process.exit(worse || rows.values().some(r => !r.now) ? 1 : 0);

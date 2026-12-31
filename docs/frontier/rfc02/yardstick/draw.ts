/** Draws programs that nobody has worked on, for a blind count.

    bun draw.ts OUT SEED [--manual 160] [--scripts 40] [--not DIR]... [--ref origin/main] [--julia DIR] [--skip PATTERN]

Two pools: the examples with a prompt in Julia's manual (each code block of doc/src/manual/*.md at v1.14.0-rc2 is a program), and Verne's
conformance scripts of --ref. A program is left out if its text or its name is in a --not folder (`in/`, `names.json`) already, or if it has to do with regular
expressions, which are judged apart, or matches --skip. The rest are put in the order of SHA-256 of `SEED|name`, and the first ones are taken. So the seed fixes the
draw, and nothing about a program's answer has a part in it. OUT gets `in/`, `names.json` and `draw.tsv`, as yardstick.py wants them. */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

const text = { type: "string" } as const;
const { positionals: [out, seed], values: opt } = parseArgs({ allowPositionals: true, options: {
  manual: { ...text, default: "160" }, scripts: { ...text, default: "40" }, not: { ...text, multiple: true, default: [] }, ref: { ...text, default: "origin/main" }, skip: text,
  julia: { ...text, default: join(homedir(), "src/crutcher/julia") } } });
if (!out || !seed) { console.error(readFileSync(import.meta.path, "utf8").match(/^\/\*\*([\s\S]*?)\*\//)![1]!.trim()); process.exit(2); }
if (existsSync(out)) { console.error(`${out} is there already: a draw isn't made twice`); process.exit(2); }

function git(folder: string, ...args: string[]): string {
  const p = Bun.spawnSync(["git", "-C", folder, ...args]);
  if (!p.success) throw new Error(`git ${args.join(" ")}: ${p.stderr}`);
  return p.stdout.toString();
}
/** Many files of one commit, by a single process. */
function files(folder: string, ref: string, paths: string[]): string[] {
  const p = Bun.spawnSync(["git", "-C", folder, "cat-file", "--batch"], { stdin: Buffer.from(paths.map(x => `${ref}:${x}\n`).join("")), maxBuffer: 1 << 30 });
  const all = p.stdout, found: string[] = [];
  for (let at = 0; at < all.length;) {
    const end = all.indexOf(10, at), size = Number(all.subarray(at, end).toString().split(" ")[2]);
    found.push(all.subarray(end + 1, end + 1 + size).toString()); at = end + 2 + size;
  }
  if (found.length !== paths.length) throw new Error("git cat-file left something out");
  return found;
}

/** What stands after the prompts, each with its continuation lines; as `inputs` in yardstick.py. */
function inputs(block: string): string[] {
  const found: string[] = [];
  let open = false;
  for (const line of block.split("\n")) {
    if (line.startsWith("julia> ")) { found.push(line.slice(7)); open = true; }
    else if (open && line.startsWith("       ") && line.trim()) found[found.length - 1] += "\n" + line.slice(7);
    else if (open && !line.trim()) found[found.length - 1] += "\n";
    else open = false;
  }
  return found.map(x => x.replace(/\n+$/, ""));
}

type Program = { name: string; text: string };
const list = (folder: string, ref: string, path: string, end: string) =>
  git(folder, "ls-tree", "-r", "--name-only", ref, "--", path).split("\n").filter(p => p.endsWith(end)).sort();
const pages = list(opt.julia!, "v1.14.0-rc2", "doc/src/manual/", ".md");
const manual: Program[] = files(opt.julia!, "v1.14.0-rc2", pages).flatMap((page, i) =>
  [...page.matchAll(/^([ \t]*)```([^\n]*)\n([\s\S]*?)^\1```/gm)].flatMap((m, k) => {
    const xs = inputs(m[3]!.split("\n").map(l => l.startsWith(m[1]!) ? l.slice(m[1]!.length) : l).join("\n"));
    return xs.length ? [{ name: `${pages[i]!.replace("doc/src/", "")}/#${k + 1}`, text: xs.map(x => x + "\n\x01\n").join("") }] : [];
  }));
const top = git(import.meta.dir, "rev-parse", "--show-toplevel").trim();
const paths = ["run", "unsupported"].flatMap(f => list(top, opt.ref!, `tests/conformance/${f}/`, ".jl"));
const scripts: Program[] = files(top, opt.ref!, paths).map((text, i) => ({ name: paths[i]!.replace("tests/conformance/", ""), text }));

const known = new Set(opt.not!.flatMap(d => readdirSync(join(d, "in")).map(f => readFileSync(join(d, "in", f), "utf8").trim())));
const old = new Set(opt.not!.flatMap(d => Object.values(JSON.parse(readFileSync(join(d, "names.json"), "utf8")) as Record<string, string>)));
const REGEX = /\br"|\b[Rr]egex/, SKIP = opt.skip ? new RegExp(opt.skip) : undefined;
const rank = (name: string) => createHash("sha256").update(`${seed}|${name}`).digest("hex");
const names: Record<string, string> = {}, rows: string[] = ["id\tname\trank"];
mkdirSync(join(out, "in"), { recursive: true });
// An id that begins with D is shown as the prompt would, one that begins with C runs as a script.
for (const [letter, pool, count] of [["DN", manual, Number(opt.manual)], ["CN", scripts, Number(opt.scripts)]] as const) {
  const seen = new Set<string>(), left = { known: 0, twice: 0, regex: 0 };
  const open = pool.filter(p => {
    const t = p.text.trim();
    if (known.has(t) || old.has(p.name) || old.has(p.name.replace(/\.jl$/, ""))) return left.known++, false;
    if (seen.has(t)) return left.twice++, false;
    seen.add(t);
    return REGEX.test(t) || SKIP?.test(t) ? (left.regex++, false) : true;
  }).sort((a, b) => rank(a.name) < rank(b.name) ? -1 : 1);
  console.log(`${letter}: ${pool.length} programs; left out: ${left.known} known, ${left.twice} twice, ${left.regex} with regular expressions; ${open.length} to draw from, ${count} drawn`);
  if (open.length < count) throw new Error("too few");
  open.slice(0, count).forEach((p, i) => {
    const id = letter + String(i + 1).padStart(3, "0");
    names[id] = p.name; rows.push([id, p.name, rank(p.name).slice(0, 16)].join("\t"));
    writeFileSync(join(out, "in", id + ".in"), p.text);
  });
}
writeFileSync(join(out, "names.json"), JSON.stringify(names, null, 0));
writeFileSync(join(out, "draw.tsv"), rows.join("\n") + "\n");

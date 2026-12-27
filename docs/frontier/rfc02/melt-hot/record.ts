// Record a state at every move. Bound the live set by paging. On each
// continuation the evaluator loads the last root of the preceding page.
import { strict as assert } from "node:assert";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { project, antt, evaluator } from "../evaluator/find";
import { pack } from "../evaluator/pack";
import { Graph } from "../reopen/graph";

const here = import.meta.dir;
const work = process.env.EVAL_WORK!;
export const dirOf = (id: string) => work + "/traces/" + id;
const read = (file: string) => readFileSync(file, "utf8");
function invoke(cwd: string, args: string[]) {
  const p = Bun.spawnSync(args, { cwd, maxBuffer: 128 << 20 });
  if (!p.success) throw Error(args[0] + " " + (p.signalCode || p.exitCode) + "\n" + p.stderr.toString().slice(-1800));
  return p.stdout;
}

function prepare(id: string, source: string, dir: string) {
  const entry = read(source + "/Run" + id + ".antt").match(/^answer = report \w+ \(nth (calls|leavers|throws) (\d+)\)$/m);
  assert(entry, id);
  const [, list, index] = entry;
  const select = list === "leavers" ? "leaver" : "program";
  const src = dir + "/src/";
  mkdirSync(src, { recursive: true });
  writeFileSync(dir + "/antt-project.json", project("film", { julia: resolve(here, "../definition") }));
  copyFileSync(here + "/../evaluator/theorem/Claim.antt", src + "Claim.antt");
  copyFileSync(source + "/" + id + "Image.antt", src + "InputImage.antt");
  copyFileSync(here + "/Trace.antt", src + "Trace.antt");
  writeFileSync(src + "Lib.antt", "pub mod Claim\npub mod InputImage\npub mod Entry\npub mod Trace\n");
  writeFileSync(src + "Entry.antt", `from julia.State use Val
from julia.Lists use nth
from film.InputImage use ${list}
from film.Claim use ${select}

abbrev pub call : Val
call = ${select} (nth ${list} ${index})
`);
  const core = invoke(dir, [antt(), "print", "-j", "1", "--process-memory", "3GiB", "--standalone", "src/Trace.antt", "machine"]);
  writeFileSync(dir + "/core", core);
  pack(dir + "/core", "film.Trace.machine", dir + "/pack");
  unlinkSync(dir + "/core");
}

export type Index = { id: string; moves: number; pages: number; ending: string; requests: number };
export function loadIndex(id: string): Index { return JSON.parse(read(dirOf(id) + "/index.json")); }
export function ctors(id: string): string[] { return JSON.parse(read(dirOf(id) + "/pack.json")).ctors; }
export function page(id: string, n: number, names = ctors(id)) {
  return new Graph(Bun.zstdDecompressSync(readFileSync(dirOf(id) + "/" + n + ".zst")), names);
}

function record(id: string, group: string) {
  const dir = dirOf(id);
  prepare(id, work + "/" + group + "/project/src", dir);
  const names = ctors(id);
  const binary = evaluator();
  let moves = 0, pages = 0, cut = 0;
  for (;;) {
    const file = dir + "/part" + (pages % 2);
    const old = dir + "/part" + (1 - pages % 2);
    const resume = pages === 0 ? [] : [old, String(cut)];
    assert(moves < 1_000_000, "move budget");
    invoke(dir, [binary, "pack", "--history", file, String(Math.min(8192, 1_000_000 - moves)), "1", ...resume]);
    if (pages) unlinkSync(old);
    const bytes = readFileSync(file);
    const g = new Graph(bytes, names);
    cut = g.moves;
    assert.equal(g.roots.length, cut + 1);
    moves += cut;
    writeFileSync(dir + "/" + pages++ + ".zst", Bun.zstdCompressSync(bytes));
    const last = g.roots[cut];
    if (g.num(g.get(last, "done"))) {
      const ending = g.tag(g.get(g.get(g.get(last, "state"), "over"), 0));
      const requests = g.num(g.get(last, "seen"));
      const result: Index = { id, moves, pages, ending, requests };
      writeFileSync(dir + "/index.json", JSON.stringify(result));
      unlinkSync(file);
      return result;
    }
  }
}
if (import.meta.main) {
  const [group, id] = process.argv.slice(2);
  console.log(JSON.stringify(record(id, group)));
}

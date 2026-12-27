// A few programs, one after another: print them together, pack and evaluate each. count.ts starts one of these for each core that it uses.
// Usage: bun batch.ts JOB.json   Writes a line of JSON for each program as soon as it's known.
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { judge, parse, read, said, wanted, written, type Judged } from "./answer";
import { print, rootOf, type Program } from "./core";
import { evaluate } from "./evaluate";
import { pack } from "./pack";

export type Job = {
  antt: string; bin: string; project: string; cache: string; limit: number;
  there?: Record<string, string>;       // for each id a file with the checker's answer, or with that of an earlier count
  batch: string; folder: string; programs: Program[];
};
export type Answer = Judged & { said: string };
export type Row = { id: string; note: string; now?: Answer; failed?: string; there?: Answer; ns: number };

const job: Job = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const env = { ...process.env, ANTT_CACHE_DIR: job.cache };
const src = (name: string) => readFileSync(job.project + "/src/" + name + ".antt", "utf8");
const line = (e: unknown) => (e instanceof Error ? e.message : String(e)).replaceAll(job.project + "/", "").replace(/\s+/g, " ").slice(0, 400);

function one(p: Program, unprinted?: string) {
  const row: Row = { id: p.id, note: "", ns: 0 }, file = job.folder + "/" + p.image;
  try {
    const want = wanted(src("Run" + p.image), src(p.image + "Image"), p.term), there = job.there?.[p.id];
    row.note = want.note;
    if (there && existsSync(there)) {
      const text = JSON.parse(readFileSync(there, "utf8")).out as string, s = read(text);
      row.there = { ...judge(s, want), said: written(s) };
    }
    if (unprinted) throw Error(unprinted);
    pack(file + ".core", rootOf(p), file + ".pack", job.folder + "/shared.core");
    const { wire, ns } = evaluate(job.bin, [file + ".pack", "--disable=0"], job.limit);
    const s = said(parse(wire, JSON.parse(readFileSync(file + ".pack.json", "utf8")).ctors));
    Object.assign(row, { ns, now: { ...judge(s, want), said: written(s) } });
  } catch (e) { row.failed = line(e); }
  console.log(JSON.stringify(row));
}

function all(programs: Program[]) {
  let unprinted: string | undefined;
  rmSync(job.folder, { recursive: true, force: true });
  mkdirSync(job.folder, { recursive: true });
  try { print(job.antt, job.project, job.folder, programs, job.batch, env); }
  catch (e) {
    // one image that AnTT refuses takes the others with it: once more, each by itself
    const images = [...new Set(programs.map(p => p.image))];
    if (images.length > 1) return images.forEach(x => all(programs.filter(p => p.image === x)));
    unprinted = "AnTT refuses the image with this definition: " + line(e);
  }
  for (const p of programs) one(p, unprinted);
}
all(job.programs);
rmSync(job.folder, { recursive: true, force: true });

/** bun record.ts OUT DIR... : record.jl on every program (ID.in) of the folders, into OUT/ID.tsv. An ID that is in two folders is read from the last one. JULIA names the reference Julia. */
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
const [OUT, ...dirs] = process.argv.slice(2).map(p => resolve(p)) as [string, ...string[]], J = process.env.JULIA ?? "julia", W = import.meta.dir;
const files = new Map(dirs.flatMap(d => readdirSync(d).filter(f => f.endsWith(".in")).map(f => [f.slice(0, -3), d + "/" + f] as const))), ids = [...files.keys()].sort(), HOME = OUT + "/home";
mkdirSync(HOME, { recursive: true });
let next = 0; const bad: string[] = [];
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < ids.length) {
    const id = ids[next++]!, src = files.get(id)!, cwd = `${OUT}/run/${id}`;
    rmSync(cwd, { recursive: true, force: true }); mkdirSync(cwd, { recursive: true });
    const [code, err] = await new Promise<[number | null, string]>(done => {
      const p = spawn("nice", ["-n", "19", "timeout", "-s", "KILL", "60", J, "--startup-file=no", "-O1", W + "/record.jl", src, `${OUT}/${id}.tsv`],
        { cwd, env: { PATH: process.env.PATH, HOME, LANG: "C.UTF-8" }, stdio: ["ignore", "ignore", "pipe"] });
      let e = ""; p.stderr.on("data", d => { if (e.length < 2000) e += d; }); p.on("close", c => done([c, e]));
    });
    if (code !== 0 || /^(note|walk): /m.test(err)) bad.push(`${id}\t${code}\t${err.split("\n").find(l => /^(note|walk): /.test(l)) ?? err.slice(0, 160).replace(/\n/g, " ")}`);
  }
}));
await Bun.write(OUT + "/complaints.txt", bad.join("\n") + "\n");
console.log(ids.length, "programs,", bad.length, "with a complaint");

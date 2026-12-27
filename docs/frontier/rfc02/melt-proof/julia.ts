// Check fast/Julia.antt, the theorem for Julia's own definition.
//   OWN=.../own/src WATCHED="$(bun watch.ts)" bun julia.ts
// OWN as in real.ts. WATCHED is the folder that watch.ts prints.
import { cpSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const here = import.meta.dir, { OWN, WATCHED, EVAL_WORK } = process.env;
if (!OWN || !WATCHED || !EVAL_WORK) throw Error("OWN, WATCHED and EVAL_WORK are needed");
const root = resolve(EVAL_WORK, "melt-proof-julia");
if (!Bun.spawnSync(["bun", "check.ts"], { cwd: here, stdout: "ignore", stderr: "inherit" }).success) throw Error("the library doesn't check");
const { mounts } = await Bun.file(resolve(here, "antt-project.json")).json();
for (const name of ["own", "last"]) {
  mkdirSync(`${root}/${name}/src`, { recursive: true });
  await Bun.write(`${root}/${name}/antt-project.json`, JSON.stringify({ name,
    mounts: { ...mounts, melted: here, own: root + "/own" }, "native-extensions": ["nat", "char", "string"] }));
}
cpSync(OWN, root + "/own/src", { recursive: true });
for (const f of ["Host", "Julia"]) cpSync(resolve(here, `fast/${f}.antt`), `${root}/last/src/${f}.antt`);
await Bun.write(root + "/last/src/Lib.antt", ["Host", "Term", "Julia"].map(m => `pub mod ${m}\n`).join(""));
await Bun.write(root + "/last/src/Term.antt", (await Bun.file(WATCHED + "/step").text()).replace("package.ops", "ops"));
const antt = process.env.ANTT ?? resolve(process.env.HOME ?? "/", ".local/share/rattle-toolchains/3237c149/antt");
const p = Bun.spawnSync(["nice", "-n", "19", antt, "check", "-j", "2", "--process-memory", process.env.MELT_MEMORY ?? "8GiB",
  ...process.argv.slice(2), "src/Julia.antt"], { cwd: root + "/last", stdout: "inherit", stderr: "inherit" });
process.exit(p.exitCode ?? 1);

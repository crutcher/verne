// Where AnTT, its libraries and the definition are. RATTLE names the Rattle checkout, ANTT the checker, DEFINITION another definition.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const git = spawnSync("git", ["-C", import.meta.dir, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" });
const rattle = process.env.RATTLE ?? join(dirname(git.stdout.trim()), "..", "rattle");
export const antt = process.env.ANTT ?? [join(homedir(), ".local/share/rattle-toolchains/3237c149/antt"), join(rattle, "antt/target/release/antt")].find(existsSync)!;
export const julia = process.env.JULIA ?? join(homedir(), ".local/opt/julia-1.14.0-rc2/bin/julia");

/** rc2 with one more kind of binding in the condition at src/module.c:1546, `|| btokind == PARTITION_KIND_DECLARED`: number 6 in DEPARTURES.md. */
export const repaired = process.env.REPAIRED;

const libs = {
  std: join(rattle, "antt/lib"), native: join(rattle, "antt/lib/native"), text: join(rattle, "antt/lib/native-text"),
  RattleIeee: join(rattle, "rattle/logic/semantics/ieee"), RattleIntegers: join(rattle, "rattle/logic/semantics/integers"),
};
const project = (name: string, mounts: Record<string, string>) =>
  JSON.stringify({ name, mounts: { ...mounts, ...libs }, "native-extensions": ["nat", "char", "string"] });

/** Copies the definition and the adapters to `work`, and makes `work` a project that imports them as `julia.*` and `naming.*`. */
export function writeProject(work: string) {
  const definition = process.env.DEFINITION ?? join(import.meta.dir, "../definition");
  mkdirSync(work, { recursive: true });
  cpSync(join(definition, "src"), join(work, "julia/src"), { recursive: true });
  writeFileSync(join(work, "julia/antt-project.json"), project("julia", {}));
  cpSync(join(import.meta.dir, "src"), join(work, "naming/src"), { recursive: true });
  writeFileSync(join(work, "naming/antt-project.json"), project("naming", { julia: "../julia" }));
  writeFileSync(join(work, "antt-project.json"), project("inputs", { julia: "./julia", naming: "./naming" }));
}

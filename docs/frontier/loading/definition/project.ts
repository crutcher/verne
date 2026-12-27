// Where AnTT and its libraries are, and the AnTT project that the generator writes its inputs into.
// RATTLE names the Rattle checkout, ANTT the checker.
import { spawnSync } from "node:child_process";
import { cpSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const git = spawnSync("git", ["-C", import.meta.dir, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" });
const rattle = process.env.RATTLE ?? join(dirname(git.stdout.trim()), "..", "rattle");
export const antt = process.env.ANTT ?? join(rattle, "rattle/build/cargo/x86_64-unknown-linux-musl/release/antt");
export const julia = process.env.JULIA ?? "julia";

/** Copies the definition to work/definition and writes work/antt-project.json, so that the inputs
 * written there import it as `loading.*`. */
export function writeProject(work: string) {
  const libs = { std: join(rattle, "antt/lib"), native: join(rattle, "antt/lib/native") };
  const project = (name: string, mounts: Record<string, string>) =>
    JSON.stringify({ name, mounts: { ...mounts, ...libs }, "native-extensions": ["nat"] });
  const copy = join(work, "definition");
  cpSync(join(import.meta.dir, "src"), join(copy, "src"), { recursive: true });
  writeFileSync(join(copy, "antt-project.json"), project("loading", {}));
  writeFileSync(join(work, "antt-project.json"), project("inputs", { loading: copy }));
}

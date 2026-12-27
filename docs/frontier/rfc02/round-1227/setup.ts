// Writes the project files for AnTT, which need absolute paths: RATTLE=/path/to/rattle bun setup.ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const rattle = process.env.RATTLE;
if (!rattle) throw new Error("set RATTLE to Rattle's checkout");
const rfc02 = resolve(import.meta.dir, "..");
let n = 0;
for (const file of new Bun.Glob("**/antt-project.json.in").scanSync({ cwd: import.meta.dir, absolute: true })) {
  writeFileSync(file.slice(0, -3), readFileSync(file, "utf8").replaceAll("@RATTLE@", resolve(rattle)).replaceAll("@RFC02@", rfc02));
  n++;
}
const definition = resolve(rfc02, "definition/antt-project.json"); // the definition's own, which git ignores
const lib = resolve(rattle, "antt/lib"), logic = resolve(rattle, "rattle/logic/semantics");
if (!existsSync(definition))
  writeFileSync(definition, JSON.stringify({ name: "julia", mounts: { std: lib, native: lib + "/native", text: lib + "/native-text", RattleIeee: logic + "/ieee", RattleIntegers: logic + "/integers" }, "native-extensions": ["nat", "char", "string"] }) + "\n");
console.log(`${n} project files`);

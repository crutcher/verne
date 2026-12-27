// Check the proofs. bun check.ts            everything, as `antt check src`
//                   bun check.ts open       the statements that still have holes
//                   bun check.ts src|open ARGS   any antt command, such as: bun check.ts src nf src/Down.antt trips
// Needs Rattle's checkout (RATTLE, or beside the main checkout) and a scratch folder (EVAL_WORK).
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const here = import.meta.dir;
const git = Bun.spawnSync(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: here });
const main = resolve(git.stdout.toString().trim(), "..");
const rattle = process.env.RATTLE ?? resolve(main, "../rattle");
const kept = resolve(process.env.HOME ?? "/", ".local/share/rattle-toolchains/3237c149/antt");
const antt = process.env.ANTT ?? (existsSync(kept) ? kept : "antt");
const work = resolve(process.env.EVAL_WORK ?? tmpdir(), "melt-proof-stage");

const mounts: Record<string, string> = {
  std: rattle + "/antt/lib", native: rattle + "/antt/lib/native", text: rattle + "/antt/lib/native-text",
  RattleIeee: rattle + "/rattle/logic/semantics/ieee", RattleIntegers: rattle + "/rattle/logic/semantics/integers",
};
const local: [string, string, string[]][] = [
  ["julia", "../definition", ["nat", "char", "string"]],
  ["ops", "../one-evaluator/arithmetic/laws", ["nat"]],
  ["machine", "../one-evaluator/machine", ["nat"]],
  ["basis", "../stackless/basis", ["nat", "char", "string"]],
  ["terms", "../one-evaluator/terms", ["nat", "char", "string"]],
  ["driver", "../one-evaluator/prefix/model", ["nat"]],
  ["bridge", "../one-evaluator/prefix/bridge", ["nat"]],
  ["melted", ".", ["nat", "char", "string"]],
  ["ahead", "open", ["nat", "char", "string"]],
];
for (const [name, folder, native] of local) {
  // AnTT wants a project file beside the sources. Leave other folders alone: copy them.
  const own = folder === "." || folder === "open", from = resolve(here, folder);
  const to = own ? from : work + "/" + name;
  if (!own) {
    mkdirSync(to, { recursive: true });
    cpSync(from + "/src", to + "/src", { recursive: true });
  }
  writeFileSync(to + "/antt-project.json", JSON.stringify({ name, mounts, "native-extensions": native }));
  mounts[name] = to;
}
const [part = "src", ...rest] = process.argv.slice(2);
const cwd = part === "open" ? mounts.ahead : mounts.melted;
const args = rest.length ? rest : ["check", ...(part === "open" ? ["--allow-holes"] : []), "-j", "4", "src"];
const p = Bun.spawnSync(["nice", "-n", "19", antt, ...args], { cwd, stdout: "inherit", stderr: "inherit" });
process.exit(p.exitCode ?? 1);

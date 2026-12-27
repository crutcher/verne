// Write only in the scratch project. Never count a proposal until the checker
// accepts the complete file with its imports. Keep the full diagnostics.
import { appendFileSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { firstExit, generate, type Interval } from "./rank";

export function verify(project: string, dst: string, code: string) {
  const work = process.env.EVAL_WORK;
  if (!work || !realpathSync(project).startsWith(realpathSync(work)+"/") || !/^[A-Z]\w*$/.test(dst))
    throw Error("Expected a scratch project under EVAL_WORK and a module name");
  const file = "src/"+dst+".antt";
  const lib = resolve(project, "src/Lib.antt");
  writeFileSync(resolve(project, file), code);
  const line = "pub mod "+dst+"\n";
  if (!readFileSync(lib, "utf8").includes(line)) appendFileSync(lib, line);
  const antt = process.env.ANTT || process.env.HOME+"/.local/share/rattle-toolchains/3237c149/antt";
  const p = Bun.spawnSync(["timeout", "-k", "2", "110", antt, "check", "-j", "2", "--process-memory", "4GiB", file], {cwd: project});
  const log = p.stderr.toString()+"\n"+p.stdout.toString();
  writeFileSync(resolve(project, dst+".log"), log);
  if (!p.success) {
    const error = log.match(/^src\/.*?\.antt:\d+:\d+: (?!warning:|note:).+/m)?.[0] ?? "See "+dst+".log";
    const goal = log.match(/where it asks for (`[^`]+`)/)?.[1];
    throw Error("AnTT exit "+p.exitCode+". "+error+(goal ? "\nOpen goal "+goal : ""));
  }
}

export function proveRank(project: string, mod: string, range?: Interval) {
  const name = (range ? "Range" : "Rank")+mod;
  const source = readFileSync(resolve(project, "src", mod+".antt"), "utf8");
  const r = generate(source, mod, range);
  verify(project, name, r.code);
  const top = /^pub top : /m.test(r.code) ? name+".top" : undefined;
  return {theorem: name+"."+r.claim, kind: r.rank, budget: r.budget, claim: r.claim, top};
}

export function partial(project: string, mod: string) {
  const name = "Exit"+mod;
  const source = readFileSync(resolve(project, "src", mod+".antt"), "utf8");
  const result = firstExit(source, mod);
  verify(project, name, result.code);
  const nonpositiveZero = result.condition === "(less 0 arg0) ≡ false" && result.value === "(i 0)";
  const message = nonpositiveZero ? name+".covered checks that every nonpositive Int64 returns zero."
    : name+".covered checks "+result.value+" when "+result.condition;
  return {message, nonpositiveZero};
}

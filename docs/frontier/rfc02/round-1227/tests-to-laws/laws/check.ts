// The generator chooses the statement from the tests. The handwritten
// interface and rewrite library never see the examples.
import { appendFileSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Law } from "./infer";

export type Miss = {law: Law, a: bigint, b: bigint, expected: bigint, got: bigint};
// The frozen BaseImage.antt assigns these two function type numbers.
const entry = {gcd: 113, lcm: 195};

function emit(laws: Law[], misses: Miss[]): string {
  let code = `-- Generated from the Int64 instances of test/intfuncs.jl.
from Prim.Native.Nat use ℕ, ◌<◌, ◌^◌
from std.List use [], ◌∷◌
from std.Path use refl, ◌≡◌
from julia.State use returned
from unknown.BaseCommon use Ends, ends, i, start
from unknown.BaseGcd use ending
from unknown.BaseNumbers use gcd_zero, gcd_zero_left, mag, mag_top, mag_zero
from native.Nat use div-one, mul-one, mul-zero, one-mul, zero-div, zero-mul
from unknown.WordFacts use divisor_one, from_gcd, from_lcm, mag_one, one_divisor

`;
  for (const {op, fixed, side, result, lines} of laws) {
    const id = entry[op];
    const name = op+"_"+fixed+(side === 0 ? "_left" : "_right");
    const [a,b] = side === 0 ? [fixed, "x"] : ["x", fixed];
    const checked = result === "checked_abs";
    if (!checked && !/^[01]$/.test(result)) throw Error("No proof rule for "+result);
    const d = checked ? "(mag 64 x)" : result;
    const out = checked ? "(ending "+d+")" : "(returned (i "+d+"))";
    const size = checked ? "(mag_top x h)" : "omega";
    code += `-- Lines ${lines.join(", ")}
pub ${name} : (x : ℕ) → x < 2 ^ 64 → Ends (start ${id} [ i ${a}, i ${b} ]) ${out}
${name} x h = from_${op} ${a} ${b} ${d} ${side === 0 ? "omega h" : "h omega"} ${size}
  (simp (mag_zero, mag_one, gcd_zero_left, gcd_zero, divisor_one, one_divisor,
         div-one, mul-one, mul-zero, one-mul, zero-div, zero-mul))

`;
  }
  for (const {law,a,b,expected,got} of misses) {
    const word = (n: bigint) => BigInt.asUintN(64,n);
    const id = entry[law.op];
    const call = "(start "+id+" [ i "+word(a)+", i "+word(b)+" ])";
    const name = "refute_"+law.lines.join("_");
    if (law.result !== String(expected)) throw Error("Need a nonconstant refutation");
    code += `-- Lines ${law.lines.join(", ")} suggest constant ${expected}. Try ${law.op}(${a}, ${b}).
pub ${name} : Ends ${call} (returned (i ${word(got)})) × (◌≡◌ {A = ℕ} ${word(got)} ${word(expected)} → ⊥)
${name} = (ends 64 ${call} (returned (i ${word(got)})) refl, λ e. absurd omega)

`;
  }
  return code.trimEnd()+"\n";
}

export function project(work: string) {
  const root = resolve(import.meta.dir, "../../../");
  const dir = mkdtempSync(resolve(work, "proof-"));
  symlinkSync(root+"/definition", dir+"/definition");
  const cwd = dir+"/unknown-inputs";
  mkdirSync(cwd);
  cpSync(root+"/unknown-inputs/src", cwd+"/src", {recursive: true});
  copyFileSync(root+"/unknown-inputs/antt.sh", cwd+"/antt.sh");
  return cwd;
}

export function verify(cwd: string, name: string, code: string, cold: boolean) {
  const file = "src/"+name+".antt";
  appendFileSync(cwd+"/src/Lib.antt", "pub mod "+name+"\n");
  writeFileSync(cwd+"/"+file, code);
  console.log(cwd+"/"+file);
  const flags = cold ? ["--no-cache"] : [];
  const env = {...process.env, EVAL_WORK: resolve(cwd,".."), RATTLE: process.env.RATTLE || process.env.HOME+"/src/crutcher/rattle"};
  const p = Bun.spawnSync(["timeout","-k","2","110","bash","antt.sh","check",...flags,
    "-j","2","--process-memory","4GiB",file], {cwd, env});
  const log = p.stdout.toString()+p.stderr.toString();
  writeFileSync(cwd+"/"+name+".log", log);
  if (!p.success) throw Error("AnTT exit "+p.exitCode+", see "+name+".log\n"+log.slice(-900));
  const counts = log.match(/\d+ declaration\(s\) admitted, \d+ rejected, \d+ with holes/);
  console.log("AnTT", name, flags.join(" "), counts?.[0] ?? "accepted", log.trim().split("\n").at(-1));
}

export function check(work: string, laws: Law[], misses: Miss[], cold: boolean) {
  if (!laws.length) throw Error("No laws to check");
  const cwd = project(work);
  copyFileSync(import.meta.dir+"/WordFacts.antt", cwd+"/src/WordFacts.antt");
  appendFileSync(cwd+"/src/Lib.antt", "pub mod WordFacts\n");
  verify(cwd, "Inferred", emit(laws, misses), cold);
  return cwd;
}

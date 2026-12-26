// Compare the value or failure tag from each answer to rc1. Give each equation its own
// declaration so the checker reports which example disagrees.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { prepareProject } from "../workflow";

const work = process.env.EVAL_WORK;
if (!work) throw Error("set EVAL_WORK to an existing scratch directory");
const julia = process.env.JULIA || process.env.HOME + "/.local/opt/julia-1.14.0-rc1/bin/julia";
const antt = process.env.ANTT || process.env.HOME + "/.local/share/rattle-toolchains/3237c149/antt";
const names: Record<string, string> = {
  acotd: "LotAcotd",
  fill: "LotFill",
  exp10: "LotExp10",
  isassigned: "LotAssigned",
  minus: "LotMinus",
  search: "LotSearch",
  reshape: "LotReshape",
  lcm: "LotLcm",
  evalpoly: "LotEvalpoly",
  minimum: "LotMinimum",
  chardiff: "LotChardiff",
  argmax: "LotArgmax",
  charadd: "LotCharadd",
  malformed: "LotMalformed",
  stack: "LotStack",
  issubset: "LotIssubset",
  hypot: "LotHypot",
  extrema: "LotExtrema",
  all: "LotAll",
  maximum: "LotMaximum",
  issorted: "LotIssorted",
};
const selected = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(names);
prepareProject();
const dir = mkdtempSync(work + "/lot-");
mkdirSync(dir + "/src");
copyFileSync("antt-project.json", dir + "/antt-project.json");
for (const f of readdirSync("src")) if (f.endsWith(".antt")) copyFileSync("src/" + f, dir + "/src/" + f);
const lib = readFileSync("src/Lib.antt", "utf8");
writeFileSync(dir + "/src/Lib.antt", lib + "pub mod LotSamples\n");
let cases = 0;
const distinct = new Set<string>();
for (const name of selected) {
  const mod = names[name];
  if (!mod) throw Error("unknown sample set " + name);
  const result = Bun.spawnSync(["nice", "-n", "19", julia, "-O1", "--startup-file=no", "--threads=1",
    "-C", "x86-64", "lot/check.jl", name], { env: { ...process.env, ANTT_CASES: "1" } });
  if (!result.success) throw Error(result.stderr.toString());
  const lines = result.stdout.toString().split("\n");
  const rows = lines.filter(s => s.includes("\t"));
  if (rows.length !== 1000) throw Error("wrong sample count for " + name);
  const start = performance.now();
  const head = "from std.Option use some, none\nfrom std.Path use refl, ◌≡◌\nfrom std.List use [], ◌∷◌\nfrom std.Bool use false, true\n" +
    "from unknown." + mod + " use answer" + (name === "charadd" ? ", character, malformed, inexact, outside" : "") + "\n";
  // Count repeated arguments once for coverage, but check every equation.
  const inputs = new Set<string>();
  const source = rows.map((row, k) => {
    const [expr, value] = row.split("\t");
    inputs.add(expr!);
    return "sample" + k + " : " + expr + " ≡ " + value + "\nsample" + k + " = refl\n";
  }).join("");
  writeFileSync(dir + "/src/LotSamples.antt", head + source);
  const check = Bun.spawnSync(["nice", "-n", "19", antt, "check", "-j", "2", "--process-memory", "4GiB",
    "src/LotSamples.antt"], { cwd: dir });
  if (!check.success) throw Error(dir + "\n" + (check.stderr.toString() + check.stdout.toString()).slice(0, 1500));
  cases += rows.length;
  for (const expr of inputs) distinct.add(name + "\t" + expr);
  console.log(name, rows.length, "cases checked in AnTT,", inputs.size, "distinct argument expressions,",
    ((performance.now() - start) / 1000).toFixed(1), "s");
  for (const line of lines) if (line && !line.includes("\t")) console.log(line);
}
console.log(cases, "cases,", distinct.size, "distinct method and argument pairs");

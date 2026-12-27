// Assemble a standalone AnTT project from Verne and the corresponding Rattle checkout.
import { mkdirSync, mkdtempSync, readFileSync, copyFileSync, writeFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { declarations, types } from "./types.ts";

const RATTLE = Bun.env.RATTLE ?? resolve(Bun.env.HOME!, "src/crutcher/rattle");
const root = resolve(import.meta.dir, "../../../..");
if (!Bun.env.EVAL_WORK) throw Error("Set EVAL_WORK to a scratch directory.");
const dir = mkdtempSync(resolve(Bun.env.EVAL_WORK, "laws-"));
const logic = resolve(RATTLE, "rattle/logic"), lib = resolve(RATTLE, "antt/lib");
const read = (path: string) => readFileSync(path, "utf8");
const mounts = Object.entries<string>(JSON.parse(read(logic + "/generated/antt-project.json")).mounts)
  .map(([name, path]) => [name, resolve(logic, "generated", path)]);

function write(file: string, contents: string) {
  const path = resolve(dir, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents, { flag: "wx" });
}
function mods(path: string, names: string[]) {
  write("src/" + path + ".antt", names.map(n => "pub mod " + n + "\n").join(""));
}
function copyModule(file: string, to: string) {
  if (statSync(file).isDirectory()) {
    for (const f of readdirSync(file)) copyModule(file + "/" + f, to + "/" + f);
    return;
  }
  const path = resolve(dir, "src", to);
  if (!path.startsWith(dir + "/src/") || existsSync(path)) throw Error(path);
  mkdirSync(dirname(path), { recursive: true });
  copyFileSync(file, path);
}

write("antt-project.json", JSON.stringify({
  name: "Rattle", "native-extensions": ["nat", "char", "string"],
  mounts: {
    ...Object.fromEntries(mounts), std: lib, native: lib + "/native", text: lib + "/native-text",
    RattleIntegers: logic + "/semantics/integers", RattleIeee: logic + "/semantics/ieee",
    RattleGenerated: logic + "/generated", RattleSep: logic + "/sep",
  },
}));

const crates = [
  "rattle/facts", "rattle/show", "math/nat", "math/bigint", "math/bigfloat", "util/normalize",
  "util/numtext", "util/utf8", "util/unicode",
  ...["semantics", "ast", "base", "lexer", "syntax", "types", "ir", "dispatch", "eval", "lower"]
    .map(c => "verne/" + c),
];
mods("Lib", ["BaseLaws", "core", "std", ...crates.map(c => c.split("/")[1]!)]);
function subset(name: string, base: string, children: string[]) {
  mods(name + "/specs", name === "eval" ? [...children, "Lemmas"] : children);
  for (const c of children) {
    const path = base + "/specs/" + c;
    copyModule(path + ".antt", name + "/specs/" + c + ".antt");
    if (existsSync(path)) copyModule(path, name + "/specs/" + c);
  }
}
mods("core", ["specs"]);
mods("std", ["specs"]);
subset("core", RATTLE + "/rattle/library/core", ["Numbers", "Lemmas", "Sequences", "Unsafe"]);
subset("std", RATTLE + "/rattle/library/std", ["System"]);
const lemmas = "eval/specs/Lemmas";
for (const path of crates) {
  const name = path.split("/")[1]!, base = root + "/crates/" + path;
  const items = types[name];
  mods(name, [...(items ? ["types"] : []), "specs"]);
  if (items) write("src/" + name + "/types.antt", declarations(name, base, items));
  if (name === "eval") {
    subset(name, base, [
      "BaseNames", "BaseMethods", "Candidates", "Text", "Chars", "Classes", "Parse", "Ops", "Builtins",
      "Eval", "Monad", "Process", "Modules", "Reflect", "Define", "Params", "Ambiguity", "Closest",
      "Construct", "EvalIr", "NamedTuples", "Foreign", "Interaction",
    ]);
    const selected = ["Walk", "Machine", "Trace", "Agree"];
    mods(lemmas, selected);
    for (const c of selected) copyModule(base + "/lemmas/" + c + ".antt", lemmas + "/" + c + ".antt");
  } else {
    copyModule(base + "/specs", name + "/specs");
    if (existsSync(base + "/lemmas")) copyModule(base + "/lemmas", name + "/specs/Lemmas");
  }
}

copyModule(import.meta.dir + "/src", "BaseLaws");
// Read the original line, including the LF, directly from the distribution.
const base = Bun.env.JULIA_BASE ?? resolve(Bun.env.HOME!, ".local/opt/julia-1.14.0-rc1/share/julia/base");
let pins = "from Prim.Native.Nat use ℕ\nfrom std.List use List\nfrom text.TextBytes use bytes\n";
for (const [file, items, digest] of [
  ["operators.jl", { ne: 323, gt: 428, ge: 484 },
    "ec142093badec1859a4b1285963a7c2c494371948d1e3c84201ba427303a2dcf"],
  ["strings/unicode.jl", { digit: 499, cntrl: 568, xdigit: 659 },
    "333c83ac9e6963226955a36bc5c3188a30a1c5aae2f5f10fd1bdb3d66f33a41d"],
] as const) {
  const lines = read(resolve(base, file)).split(/(?<=\n)/);
  const hash = new Bun.CryptoHasher("sha256");
  for (const [name, line] of Object.entries(items)) {
    const source = lines[line - 1];
    if (!source || !/^[ -~]+\n$/.test(source)) throw Error(file + ":" + line);
    hash.update(source);
    pins += `\n-- base/${file}:${line}\nabbrev pub ${name}_src : List ℕ\n${name}_src = bytes ${JSON.stringify(source)}\n`;
  }
  if (hash.digest("hex") !== digest) throw Error("Source lines differ from rc1 in " + file);
}
write("src/BaseLaws/Pins.antt", pins);
console.log("Project and report in", dir);

// One checker process. Report checks the file and its entire import closure.
// Also require every local proof file and each public source witness to be there.
const antt = Bun.env.ANTT ?? resolve(Bun.env.HOME!, ".local/share/rattle-toolchains/3237c149/antt");
const result = Bun.spawnSync([antt, "report", "--no-cache", "--process-memory", "8GiB", "src/BaseLaws/Lib.antt"],
  { cwd: dir, stderr: "inherit" });
write("report.json", result.stdout.toString());
if (!result.success) throw Error("AnTT failed. See " + dir + "/report.json");

type Checked = {
  verdict: string;
  holes: { declarations: number; goals: number };
  elaborated_this_run: boolean;
  reused_declarations: number;
};
function accepted(item: Checked) {
  return item.verdict === "accepted" && item.elaborated_this_run && item.reused_declarations === 0
    && item.holes.declarations === 0 && item.holes.goals === 0;
}
const report = JSON.parse(result.stdout.toString());
const modules = new Set<string>();
if (!accepted(report) || report.trust.assumed.length || report.trust.on_trust.length
    || report.trust.on_trust_elsewhere || report.trust.cached_with_natives.length)
  throw Error("Expected a check without holes, axioms or cached admissions");
for (const m of report.modules) {
  if (!accepted(m) || !m.kernel_checked) throw Error("Unchecked dependency " + m.name);
  modules.add(m.name);
}
for (const file of readdirSync(dir + "/src/BaseLaws")) {
  if (file !== "Lib.antt" && !modules.has("Rattle.BaseLaws." + file.replace(/\.antt$/, "")))
    throw Error("Missing import of " + file);
}
const admitted = new Set<string>();
for (const d of report.declarations) {
  if (d.status !== "admitted" || !d.kernel_checked || d.assumed) throw Error("Unchecked declaration " + d.name);
  admitted.add(d.name);
}
for (const name of ["source_ne", "source_gt", "source_ge", "source_digit", "source_cntrl", "source_xdigit",
  "source_ne_all", "source_gt_all", "source_ge_all", "source_gt_returns", "source_ge_returns", "different_gt", "different_ge"]) {
  if (!admitted.has(name)) throw Error("Missing witness " + name);
}
console.log(`Accepted ${admitted.size} declarations in Lib.antt and ${modules.size} imports, no holes or axioms.`);

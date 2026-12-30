// Build a measurement driver with the same pinned Verne source as base-methods.
// The measurement build changes only copies in scratch.
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { compile } from "../native/compile.ts";

const revision = "92cd401b1784fbfc40c6932d00aa5e62f86c83c1";
const here = import.meta.dir;
const root = resolve(here, "../../../../..");
const rattle = resolve(process.env.RATTLE_ROOT ?? resolve(root, "../rattle"), "rattle");
const work = mkdtempSync(resolve(process.env.EVAL_WORK ?? tmpdir(), "loops-"));
console.error("Scratch directory", work);
const read = (path: string) => readFileSync(path, "utf8");

function run(...args: string[]) {
  const child = Bun.spawnSync(args, {
    cwd: work,
    env: { ...process.env, TMPDIR: work, GIT_NO_LAZY_FETCH: "1" },
    stdout: "pipe", stderr: "inherit",
  });
  if (!child.success) throw Error(args[0] + " failed " + (child.signalCode ?? child.exitCode));
  return child.stdout.toString();
}

const crates = [
  "rattle/facts", "rattle/show", "math/nat", "math/bigint", "math/bigfloat",
  "util/numtext", "util/utf8", "util/normalize", "util/unicode",
  ..."semantics lexer syntax ast base types dispatch ir xir eval platform lower".split(" ").map(c => "verne/" + c),
];
run("git", "-C", root, "archive", "--output=" + work + "/src.tar", revision,
  ...crates.map(c => "crates/" + c + "/src"));
run("tar", "-xf", "src.tar");

// Add only fieldwise equality for the data reachable from State. Include
// the suspended frames, the dispatch cache and every SSA value.
for (const [file, names] of Object.entries({
  "types/src/lib": "Node Param Decl",
  "types/src/gstore": "GArg GNode",
  "types/src/structs": "TypeName",
  "dispatch/src/lib": "Range Entry Hit Cache",
  "xir/src/lib": "XCode",
  "eval/src/process": "PartKind Partition Global Defs Cell Gen Space UserModule Image Seal Store Process",
  "eval/src/foreign": "Buffer Request",
  "eval/src/eval_ir": "Handler Frame Machine Dest Suspended Pending State",
})) {
  const path = work + "/crates/verne/" + file + ".rt";
  let text = read(path);
  for (const name of names.split(" ")) {
    const decl = new RegExp(String.raw`^(#\[derive\([^\n)]+)(\)\]\npub (?:struct|enum) ${name} \{)`, "m");
    if (!decl.test(text)) throw Error("Missing type " + name);
    text = text.replace(decl, "$1, PartialEq$2");
  }
  writeFileSync(path, text);
}

const std = "core,os,access,heap,global,alloc,std";
const sources: string[] = [];
let deps = "";
function source(name: string, file: string) {
  sources.push(name + "=" + file + deps);
  deps += "," + name;
}
for (const c of std.split(",")) source(c, rattle + "/library/" + c + "/src/lib.rt");
for (const c of crates) source(c.split("/")[1]!, "crates/" + c + "/src/lib.rt");

const verified = process.argv.includes("--verified");
const [mode, ...selected] = process.argv.slice(2).filter(a => a !== "--verified");
const linked = mode === "--check" || mode === "--time";
const listing = mode === "--listing";
if (listing && selected.length !== 1) throw Error("Supply one Julia file after --listing");
if (!linked && !listing && mode !== "--trace" && mode !== "--export") {
  throw Error("Choose --listing FILE, --export, --trace, --check or --time");
}
const cases = read(here + "/../cases.tsv").trimEnd().split("\n").slice(1).map((line, id) => {
  const [name, n, result, edges, small, answer, count, extra] = line.split("\t");
  if (!name || !n || !result || !edges || !small || !answer || !count || extra !== undefined) {
    throw Error("Expected seven fields in cases.tsv on line " + (id + 2));
  }
  const file = resolve(here, "../cases/" + name + ".jl");
  return { name, id, file, listing: here + "/ir/" + name + ".txt", n, result, edges, small, answer, count };
});
for (const name of listing ? [] : selected) {
  if (!cases.some(c => c.name === name)) throw Error("Unknown case " + name);
}

// Compile precisely these listings, in the order of cases.tsv. Keep their
// bytes and the source bytes for a runtime check against the installation.
if (linked) {
  const lines = cases.map(c => read(c.listing));
  const native = compile(lines, verified ? cases.map(c => c.name) : undefined);
  if (verified) {
    for (const lib of ["history", "words", "verified", "plan", "playback", "jump", "entry", "resume", "invoke"]) {
      source(lib, resolve(here, "../verified", lib === "verified" ? "" : lib, "src/lib.rt"));
    }
  }
  // Only the new build links the whole-call wrappers. Keep the old
  // timing binary independent of the proof crates.
  const choice = verified ? read(resolve(here, "../verified/demo/src/choose.rt")) : `
use eval::eval_ir::{s_listen, Run, State};
use xir::XCode;

pub fn call(_id: usize, lim: usize, ci: &XCode, bodies: &Option<Vec<XCode>>,
            s: &mut State, _cap: u64, budget: u64) -> Option<Run> {
    s_listen(budget, lim, ci, bodies, s)
}
`;
  writeFileSync(work + "/choose.rt", choice + `\npub const ENABLED: bool = ${verified};\n`);
  const project = process.env.LOOP_PROJECT;
  if (project && read(resolve(project, "generated.rt")) !== native)
    throw Error("Different Rattle program from the proof run");
  writeFileSync(work + "/generated.rt", native);
  const bytes = (text: string) => "&b" + JSON.stringify(text) + "[..]";
  const arms = cases.map(c =>
    "        " + c.id + " => src == " + bytes(read(c.file)) + " && code == " + bytes(lines[c.id]!) + ",");
  writeFileSync(work + "/bound.rt", [
    "pub fn matches(id: usize, src: &[u8], code: &[u8]) -> bool {",
    "    match id {", ...arms, "        _ => false,", "    }", "}", "",
  ].join("\n"));
  for (const file of ["main.rt", "load.rt"]) copyFileSync(here + "/" + file, work + "/" + file);
  source("measure", work + "/main.rt");
} else {
  source("measure", here + (mode === "--trace" ? "/trace.rt" : "/export.rt"));
}

// O3 reserves 9 GiB of virtual address space for sparse tables.
run("prlimit", linked ? "--as=14000000000" : "--as=2500000000", "--", rattle + "/build/rattle", "build",
  "--unproved", ...(linked ? ["-O3"] : []), "--threads", "1", "--crate-name", "measure",
  "--output", work + "/measure", "--library-crates", std, ...sources);
const measure = (...args: string[]) =>
  run("prlimit", "--stack=67108864", "--as=1000000000", "--", work + "/measure", ...args);

if (listing) {
  process.stdout.write(measure(resolve(selected[0]!)));
  process.exit(0);
}

const reps = 5;
if (mode === "--check") {
  console.log("name\tturns\tbackedges\tfuels\tbudgets\tschedules\tcomparisons\tjumps\tskipped");
}
if (mode === "--time") {
  const columns = ["verne", "compiled"].flatMap(engine =>
    [...Array.from({ length: reps }, (_, i) => engine + "_ns" + (i + 1)), engine + "_median_ns"]);
  console.log(["name", "input", "result", "backedges", ...columns, "jumps", "skipped", "replay", "plain"].join("\t"));
}

for (const c of cases) {
  if (selected.length && !selected.includes(c.name)) continue;
  const invoke = (...args: string[]) => measure(c.file, String(c.id), ...args);
  if (mode === "--export") {
    writeFileSync(c.listing, measure(c.file));
  } else if (mode === "--trace") {
    const out = measure(c.file, c.small, "500");
    writeFileSync(work + "/" + c.name + ".trace", out);
    console.log(c.name, out.trim().split("\n").at(-1));
  } else if (mode === "--check") {
    const tiny = c.answer === "-" ? [c.small, "0", "0", "127"] : [c.small, c.answer, c.count, "0"];
    process.stdout.write(c.name + "\t" + invoke(...tiny));
    if (c.name === "sum") {
      process.stdout.write("wrap\t" + invoke("9223372036854775807", "0", "0", "99"));
    }
    if (c.name === "prime") {
      process.stdout.write("composite\t" + invoke("49", "0", "5", "0"));
    }
  } else if (c.result !== "-") {
    const out = invoke(c.n, c.result, c.edges, "0", String(reps), c.small, c.answer, c.count);
    const samples = out.trimEnd().split("\n").map(line => line.split("\t"));
    const counts = samples[0]!.slice(2).join("\t");
    if (samples.length !== reps || samples.some(row => row.length !== 6 || row.slice(2).join("\t") !== counts)) {
      throw Error("Inconsistent run lengths in " + c.name);
    }
    const times = [0, 1].flatMap(i => {
      const ns = samples.map(row => BigInt(row[i]!));
      return [...ns, [...ns].sort((a, b) => a < b ? -1 : a > b ? 1 : 0)[Math.floor(reps / 2)]];
    });
    console.log([c.name, c.n, c.result, c.edges, ...times, counts].join("\t"));
  }
}

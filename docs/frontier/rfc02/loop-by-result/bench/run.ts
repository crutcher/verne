// Build a measurement driver with the same pinned Verne source as base-methods.
// All generated files, including the copies with equality derives, stay in scratch.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const revision = "92cd401b1784fbfc40c6932d00aa5e62f86c83c1";
const here = import.meta.dir;
const root = resolve(here, "../../../../..");
const rattle = resolve(process.env.RATTLE_ROOT ?? resolve(root, "../rattle"), "rattle");
const work = mkdtempSync(resolve(process.env.EVAL_WORK ?? tmpdir(), "sum-"));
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
source("measure", here + "/main.rt");
run("prlimit", "--as=2500000000", "--", rattle + "/build/rattle", "build",
  "--unproved", "--threads", "1", "--crate-name", "measure", "--output", work + "/measure",
  "--library-crates", std, ...sources);
const sum = resolve(here, "../../base-methods/sum.jl");
const spec = read(resolve(here, "../../base-methods/Program.antt"));
if (!spec.includes("source = bytes " + JSON.stringify(read(sum)))) throw Error("sum.jl differs from Program.antt");
const out = run("prlimit", "--stack=67108864", "--as=1000000000", "--", work + "/measure", sum);
process.stdout.write(out);

// The last two rows cover wrapping at the CLI fuel limit. Only the
// shortcut runs there. Check its answer with unbounded arithmetic.
const cli = 1n << 62n;
const last = (cli - 12n) / 15n;
const word = BigInt.asUintN(64, last * (last + 1n) / 2n);
const limits = `${last}\t${cli}\t${word}\t-\t-\t-\t-\t38\n` +
  `${last + 1n}\t${cli}\tout_of_fuel\t-\t-\t-\t-\t24\n`;
if (out !== read(here + "/expected.tsv") + limits) throw Error("Unexpected result or step count");

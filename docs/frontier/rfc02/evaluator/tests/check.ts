// Small terms that are hard on a machine of this kind, each with the evaluator and with `antt nf`: bun tests/check.ts [BINARY] [NAME ...]
// --prepare in place of BINARY saves just the standalone prints and the checker's answers.
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import * as find from "../find";

const antt = find.antt(), packer = resolve(import.meta.dir, "../pack.ts");
const work = resolve(process.env.EVAL_WORK ?? homedir() + "/.cache/verne-evaluator") + "/stress";
const [binary = find.evaluator(), ...names] = process.argv.slice(2);
const all = [
  "simple", "fields", "higher", "woods", "branch", "unicode", "symbols", "retained", "suffix", "shadow", "indexed", "mixed",
  "after", "order", "small", "empty", "zeros", "edges", "wide", "powers",
  "sparse", "ignored", "shared", "deep", "long",
];

function run(...cmd: string[]) {
  const p = Bun.spawnSync(["timeout", "15", ...cmd], { cwd: work });
  if (p.exitCode !== 0 || !p.success) {
    throw Error(`${cmd.join(" ")} exited ${p.exitCode} ${p.signalCode ?? ""}\n${p.stderr.toString().slice(-900)}`);
  }
  return p.stdout.toString().trim();
}

function checker(cmd: string, ...args: string[]) {
  return run(antt, cmd, "-j", "1", "--process-memory", "1GiB", "--no-cache", ...args);
}

// Terms return either a natural or a flat tuple of naturals. Check the record labels too.
function render(output: string, packed: string): string {
  const rows = output.split("\n");
  if (!rows.pop()?.startsWith("T")) throw Error("missing timing");
  const record = rows[0]?.match(/^C(\d+) (\d+)$/);
  if (record) {
    rows.shift();
    const { ctors } = JSON.parse(readFileSync(packed + ".json", "utf8"));
    const shape = "#record:" + rows.map((_, i) => i).join(",");
    if (Number(record[2]) !== rows.length || ctors[Number(record[1])] !== shape) {
      throw Error(`unexpected tuple header ${record[0]} for ${shape}`);
    }
  } else if (rows.length !== 1) throw Error("expected a single natural");
  for (const line of rows) if (!/^N[0-9]+$/.test(line)) throw Error(`expected natural, got ${line}`);
  const values = rows.map(x => x.slice(1)).join(", ");
  return record ? `(${values})` : values;
}

mkdirSync(work + "/src", { recursive: true });
copyFileSync(import.meta.dir + "/Stress.antt", work + "/src/Stress.antt");
writeFileSync(work + "/src/Lib.antt", "pub mod Stress\n");
writeFileSync(work + "/antt-project.json", JSON.stringify({
  name: "stress", "native-extensions": ["nat", "char", "string"],
}));
checker("check", "src");
const chosen = names.length ? names : all;
let passed = 0;
for (const name of chosen) {
  if (!all.includes(name)) throw Error("unknown case " + name);
  const base = `${work}/${name}`;
  try {
    const want = checker("nf", "--whole", "src/Stress.antt", name);
    writeFileSync(base + ".nf", want + "\n");
    writeFileSync(base + ".core", checker("print", "--standalone", "src/Stress.antt", name) + "\n");
    if (binary !== "--prepare") {
      const packed = base + ".pack";
      run(process.execPath, packer, base + ".core", "stress.Stress." + name, packed);
      const out = run("prlimit", "--stack=1048576", "--as=1500000000", resolve(binary), packed);
      const got = render(out, packed);
      if (got !== want) throw Error(`got ${got}, expected ${want}`);
    }
    passed++;
  } catch (error) {
    console.error(name, String(error));
  }
}
console.log(`${passed}/${chosen.length} ${binary === "--prepare" ? "prepared" : "matched antt nf"}`);
if (passed !== chosen.length) process.exitCode = 1;

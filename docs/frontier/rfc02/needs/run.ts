// nice -n 19 bun docs/frontier/rfc02/needs/run.ts
//
// `--hosts NAME ...` only compares these programs with rc1 and Verne's compiler, and `--controls` only runs the reference controls. So the last
// part can run as nine processes side by side. Build the compiler first and point VERNE at it, or each of them builds it.
import { copyFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { antt, evaluator } from "../evaluator/find";
import { pack } from "../evaluator/pack";
import { check, here, init, probe, rc1, read, root, run, verne, work, write } from "./common";
import { transfer } from "./archive";
import { rewind } from "./rewind";

const def = resolve(here, "../definition"), julia = work + "/julia", source = work + "/needs";
const programs = ["deep", "budget", "trace", "line", "tasks", "garbage", "file", "readline"];
const program = (name: string) => read(here + "/programs/" + name + ".jl");
console.log("Results in " + work);

// Use the same exporter as evaluator/count.ts, invoked directly to set the
// reference flags and supply identical input on each exporter pass.
function images() {
  init(julia, "julia", [], {});
  // Only use the definition's own Lib.antt. Keep the original tree read-only.
  for (const file of readdirSync(def + "/src").filter(f => f.endsWith(".antt")))
    copyFileSync(def + "/src/" + file, julia + "/src/" + file);
  const proofs = readdirSync(here + "/proofs").filter(f => f.endsWith(".antt")).sort();
  init(source, "needs", ["SevenImage", "ListenImage", ...proofs.map(f => f.slice(0, -5))], { julia });
  for (const file of proofs) copyFileSync(here + "/proofs/" + file, source + "/src/" + file);
  for (const [name, group] of [
    ["seven", programs.filter(p => p !== "line" && p !== "readline")],
    ["listen", ["line", "readline"]],
  ] as const) {
    const file = name + ".jl";
    write(work + "/" + file, group.map(program).join(""));
    const result = run([...rc1, def + "/tools/export.jl", "--batch", file, source + "/src"], work, "abc\n".repeat(128));
    write(work + "/" + name + ".log", result.out + result.err);
    if (!result.out.includes(group.length + " calls, 0 throws, 0 programs left out"))
      throw Error("Missing cases from " + file + "\n" + result.out.slice(-500));
    console.log(result.out.split("\n")[0]);
  }
}

function evaluate(module: string, term: string, bin: string) {
  const base = work + "/" + term;
  write(base + ".core", run([antt(), "print", "-j", "1", "--process-memory", "2GiB",
    "--standalone", "src/" + module + ".antt", term], source).out);
  pack(base + ".core", "needs." + module + "." + term, base + ".pack");
  const r = probe([bin, base + ".pack"]);
  write(base + ".wire", r.out + r.err);
  if (term === "big" && r.err.includes("live graph exceeds configured space")) {
    console.log("Million-call execution stopped at the evaluator's live graph limit. See Depth.antt.");
    return;
  }
  if (!r.ok) throw Error("Evaluator failed. See " + base + ".wire\n" + r.err.slice(-300));
  const values = [...r.out.matchAll(/^N(\d+)$/gm)].map(m => Number(m[1]));
  const expected = term === "big" ? [1000001] : [1001, 20, 18, 3, 40, 2, 42];
  if (values.join() !== expected.join()) throw Error("Unexpected evaluator answer " + r.out.slice(0, 400));
  console.log("Evaluator " + term + "  " + values.join("  "));
}

function compare(cli: string, names = programs) {
  console.log("Program   rc1   verne   verne --machine");
  const expected = ["overflow", "20", "18", "ready>3", "40", "42", "42", "ready>3"];
  const main = ["overflow", "20", "unsupported", "ready>unsupported", "unsupported", "42", "42", "ready>unsupported"];
  const rows: string[] = [];
  for (const [index, name] of programs.entries()) {
    if (!names.includes(name)) continue;
    const call = index === 0 ? "descend(1000000)" : "t00" + (index + 1) + "()";
    write(work + "/" + name + ".jl", program(name) + "println(" + call + ")\n");
    const row = [name];
    for (const [label, command] of [["rc1", rc1], ["default", [cli]], ["machine", [cli, "--machine"]]] as const) {
      const r = probe([...command, name + ".jl"], "abc\n");
      const id = work + "/" + name + "." + label;
      write(id + ".out", r.out);
      write(id + ".err", r.err);
      const error = r.err.includes("StackOverflowError") ? "overflow" :
        r.err.includes("not supported by verne yet") ? "unsupported" : "";
      const verdict = r.out.trimEnd() + error;
      if (r.status !== (error ? 1 : 0) || verdict !== (label === "rc1" ? expected : main)[index])
        throw Error("Unexpected " + label + " result for " + name + ". See " + id + ".{out,err}");
      row.push(verdict);
    }
    rows.push(row.join("\t"));
    console.log(row.join("  "));
  }
  write(work + "/hosts.tsv", rows.join("\n") + "\n");
}

function reference() {
  const controls = run([...rc1, here + "/controls.jl"]).out.trimEnd();
  console.log(controls);
  if (controls !== "threw 17 in leaf four three two one\ncannot serialize a running Task\nretained 2/10\nios_putc AB returned 1 1")
    throw Error("Revisit the reference controls");
}

const chosen = Bun.argv.slice(2).filter(a => !a.startsWith("--"));
if (Bun.argv.includes("--hosts") || Bun.argv.includes("--controls")) {
  const unknown = chosen.filter(n => !programs.includes(n));
  if (unknown.length || Bun.argv.includes("--hosts") !== chosen.length > 0) throw Error("Expected --hosts with some of " + programs.join(" "));
  if (chosen.length) compare(verne(), chosen);
  if (Bun.argv.includes("--controls")) reference();
  process.exit(0);
}

images();
check(source);
console.log("AnTT checked the exported runs, including the million-call induction.");
const archive = transfer(source, julia);
rewind(archive, [11, 10, 6, 1]);
if (!process.env.EVAL_BIN)
  run(["bazel", "build", "--jobs=1", "//docs/frontier/rfc02/evaluator:evaluator_unproved"], root);
const bin = resolve(evaluator());
evaluate("Sample", "seven", bin);
if (Bun.argv.includes("--deep-probe")) evaluate("Count", "big", bin);
compare(verne());
reference();

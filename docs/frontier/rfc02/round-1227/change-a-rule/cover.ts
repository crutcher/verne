// Re-export only the documentation inputs whose changed path left the
// image. One common wrapper, one t00n per input and two independent calls
// to teach the exporter which methods display these errors.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
import { julia } from "../../evaluator/find";
import { lot, read } from "./lot";

export const ids = ["D0610", "D0318", "D0462", "D0302", "D0288", "D0442"];
const root = resolve(import.meta.dir, "../../");
if (import.meta.main) {
  const path = mkdtempSync(process.env.EVAL_WORK! + "/cover-");
  console.log(path);
  mkdirSync(path + "/images");
  function run(limit: number, ...args: string[]) {
    const p = Bun.spawnSync(["timeout","-k","2s", String(limit), julia(), "-O1", "--startup-file=no", "--threads=1",
      "-C", "x86-64", ...args], {cwd: path, stdout: "pipe", stderr: "pipe"});
    const s = p.stdout.toString() + p.stderr.toString();
    if (s) console.log(s.slice(0, 900));
    assert(p.success && !s.includes("CANT "));
  }
  const wrapper = read(root + "/yardstick/wrapped.jl");
  const k = wrapper.indexOf("let docs = ");
  assert(k > 0);
  let source = wrapper.slice(0, k);
  for (const [i, id] of ids.entries()) {
    const item = lot.find(c => c.id === id)!;
    const file = path + "/" + id + ".jls";
    run(20, root + "/yardstick/lower.jl", "--docs", item.source, file);
    source += wrapper.slice(k).replace("@DOCS@", "true").replace("@PATH@", JSON.stringify(file))
      .replace(":(t001())", ":(t00" + (i+1) + "())") + "\n";
  }
  source += 't998() = Base.invokelatest(yardstick_fails, OverflowError("integer overflow"))\n';
  source += 't999() = Base.invokelatest(yardstick_fails, UndefVarError(:a, Main))\n';
  writeFileSync(path + "/Covered.jl", source);
  run(185, root + "/definition/tools/export.jl", "--batch", "Covered.jl", "images");
}

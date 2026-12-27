// Use the generator's own encoder, under scratch mounts. Keep normal forms
// in EVAL_WORK. The extra pair per method tests the initial dispatch.
import { appendFileSync, copyFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { selection, source } from "./original";

if (!process.env.TERM_DIR) throw Error("Set TERM_DIR to the folder 'work' under the path that ../one-evaluator/generate.ts prints");
export const term = process.env.TERM_DIR;
export const markers = [734612345691n, 834612345693n];
export const methods = selection.map(({ suite, name, argc }: { suite: string; name: string; argc?: number }) => {
  const id = source(suite).split("\n").find(l => l.startsWith("typeof⟨" + name + "⟩ = named "))?.split(" ")[3];
  if (!id || !/^\d+$/.test(id)) throw Error("missing function " + name);
  return { suite, name, id, argc: argc ?? (["gcds", ">", "*"].includes(name) ? 2 : 1) };
});

export function run(cwd: string, ...cmd: string[]) {
  const p = Bun.spawnSync(cmd, { cwd, env: { ...process.env }, stderr: "inherit", maxBuffer: 64 << 20 });
  if (!p.success) throw Error("failed " + cmd.join(" "));
  return p.stdout.toString().trim();
}

export function encoder() {
  if (!process.env.EVAL_WORK) throw Error("Set EVAL_WORK to a scratch directory");
  const gen = resolve(import.meta.dir, "../one-evaluator/gen");
  const dir = run(gen, "bun", "stage.ts");
  run(dir, "bun", gen + "/bodies.ts");
  run(dir, "bun", gen + "/gen.ts");
  return dir;
}

export function prepare() {
  const dir = encoder();
  const suites = Array.from(new Set(methods.map(m => m.suite)));
  for (const suite of suites) {
    const file = suite + "Image.antt";
    copyFileSync(resolve(import.meta.dir, "../unknown-inputs/src", file), dir + "/src/" + file);
    appendFileSync(dir + "/src/Lib.antt", "pub mod " + suite + "Image\n");
  }
  appendFileSync(dir + "/src/Lib.antt", "pub mod Starts\n");
  const entries = methods.map(({ suite, id, argc }) => {
    const args = markers.slice(0, argc).map(n => "bits K.Int64 " + n).join(", ");
    return "(entry (booted " + suite + "Image.image (struct (named " + id + " empty) empty) [ " + args + " ]))";
  });
  writeFileSync(dir + "/src/Starts.antt", `from Prim.Native.Nat use ℕ
from std.List use [], ◌∷◌
from machine.Core use V, pair, num
from julia.State use State, struct, named, bits, empty, quiet
from julia.Step use move
from julia.Choice use ours
from julia.Run use booted
use julia.Known as K
from own.Encode use encodeState
${suites.map(s => "use own." + s + "Image").join("\n")}

abbrev entry : State → V
entry s = pair (encodeState s) (encodeState (move ours 0 quiet s))

abbrev pub starts : V
starts = ${entries.reduceRight((t, x) => "(pair " + x + " " + t + ")", "(num 0)")}
`);
  const result = run(dir, process.env.ANTT ?? "antt", "nf", "-j", "1", "--process-memory", "4GiB",
    "--shared", "--whole", "src/Starts.antt", "starts");
  const path = dir + "/work/starts";
  writeFileSync(path, result + "\n");
  return path;
}
if (import.meta.main) console.log(prepare());

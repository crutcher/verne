// The program of src/Watch.antt as saved terms: a step that answers only if
// the view of the state before it is the calm one. Every script that reads
// TERM_DIR then works on it as on the plain step.
//   TERM_DIR="$(bun watch.ts)" bun checker/input.ts gcds
// The calm view w is what the emitter sees on its way through a small method.
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { type V, Kind } from "../melt/values";
import { program } from "./emit";

const { TERM_DIR, EVAL_WORK } = process.env;
if (!TERM_DIR || !EVAL_WORK) throw Error("TERM_DIR and EVAL_WORK are needed");
const w = program("raise_word", false).made.shown();
if (!w || w.open) throw Error("No view");

const stuck = "(seq (Core.lit 0) Core.left)";
const spread = "(fork (seq Core.left Core.left) (fork (seq Core.left Core.right) Core.right))";
function only(w: V): string {
  if (w.k === Kind.Pair) return `(seq ${spread} (seq ${only(w.a)} ${only(w.b)}))`;
  if (w.k === Kind.Clos) return stuck;
  let c = `(Core.split ident ${stuck})`;
  for (let n = w.n; n; n--) c = `(Core.split ${stuck} ${c})`;
  return c;
}

const names = new Set(["fork", "ident", "seq"]);
const read = async (file: string) => (await Bun.file(`${TERM_DIR}/${file}`).text()).split("\n").filter(l => {
  const used = l.match(/^from machine\.Core use (.*)$/);
  used?.[1].split(", ").forEach(n => names.add(n));
  return !used && !l.startsWith("use ");
}).join("\n").replace(new RegExp(`^(abbrev pub )?${file}(?= [:=])`, "gm"), `$1whole-${file}`);
const step = await read("step"), see = await read("see");
const out = resolve(EVAL_WORK, "watched-term");
mkdirSync(out, { recursive: true });
await Bun.write(out + "/step", `use machine.Core
use package.ops
from machine.Core use ${[...names].sort().join(", ")}

${step}
${see}
abbrev pub step : Core.Code
step = seq (fork whole-step (seq Core.right whole-see)) (seq (fork Core.right Core.left) ${only(w)})
`);
for (const f of ["see", "code"]) copyFileSync(`${TERM_DIR}/${f}`, `${out}/${f}`);
console.log(out);

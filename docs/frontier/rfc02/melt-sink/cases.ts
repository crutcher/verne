// Select eight entries in the exported images. Both prepare and entries
// refer to this same list. Leave the on-disk first round untouched.
import { methods, prepare, term } from "../melt/prepare";
import { source } from "../melt/original";
import { entries } from "../melt/check";
import { fill } from "../melt/baseline";
import { type Code, zero, nil, pair, loadCode } from "../melt/values";
import { parameter, specialise } from "../melt/specialise";
import type { Method } from "../melt/samples";

const lot = methods.filter(m => ["s", "gcds", "pairs", "per_round", "two_boxes"].includes(m.name));
for (const name of ["two_fields", "sfield", "twice"]) {
  const suite = name === "two_fields" ? "Extras" : "Programs";
  const id = source(suite).split("\n").find(l => l.startsWith("typeof⟨" + name + "⟩ = named "))!.split(" ")[3];
  lot.push({ name, suite, id, argc: 1 });
}
methods.splice(0, methods.length, ...lot);

export function cases() {
  const path = process.env.STARTS ?? prepare();
  console.error("STARTS=" + path);
  const { root } = loadCode(term + "/step");
  return { root, methods: entries(path) };
}
export function melt(root: Code, m: Method) {
  const pattern = fill(m.state, Array.from({ length: m.argc }, () => parameter(true)),
    parameter(), nil, parameter(true));
  return specialise(root, pair(zero, nil), pattern);
}
if (import.meta.main) console.log(prepare());

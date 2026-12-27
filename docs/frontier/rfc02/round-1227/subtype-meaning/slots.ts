// A pair can throw before its second read. Check each old read on its
// own against the old generator's two actual single-slot observations.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";

const work = process.env.EVAL_WORK;
assert(work);
const extract = (field: string) => {
  const pair = /^\((:\w+|\w+), (:\w+|\w+)\)$/.exec(field);
  assert(pair, field);
  return [pair[1]!, pair[2]!];
};

const rows: string[][] = [];
for (const line of readFileSync(work + "/paths-1485.tsv", "utf8").trimEnd().split("\n")) {
  const [family, source, clean, retry, observed] = line.split("\t");
  assert(family && source && clean && retry && observed);
  const body = / = \(([ST]),([ST])\);/.exec(source);
  if (!body || observed === "miss") continue;
  const rule = extract(clean), prediction = extract(retry), actual = extract(observed);
  for (const i of [0, 1]) {
    rows.push([family, source.replace(body[0], " = " + body[i + 1] + ";"),
      "(" + rule[i] + ",)", "(" + prediction[i] + ",)", "(" + actual[i] + ",)",
      actual[i] === ":undefined" ? "undefined" : actual[i]!]);
  }
}
for (const [suffix, width] of [["predicted", 4], ["tsv", 6]] as const) {
  const text = rows.map(row => row.slice(0, width).join("\t")).join("\n");
  writeFileSync(work + "/paths-slots." + suffix, text + "\n");
}

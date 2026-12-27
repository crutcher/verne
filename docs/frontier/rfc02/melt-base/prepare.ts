// Stage the two probes separately so the original draw stays unchanged.
import { strict as assert } from "node:assert";
import { copyFileSync, mkdtempSync } from "node:fs";
import { run } from "../melt/prepare";
import { lot } from "../melt/draw";
import { encodeImages, images } from "../melt/images";
import { ranks } from "./cases";

const work = process.env.EVAL_WORK!;
const dir = mkdtempSync(work + "/exports-");
const probes = ["Caller", "Collect"];
for (const name of probes) {
  const src = name.toLowerCase() + ".jl";
  const report = run(import.meta.dir, process.env.JULIA!, "-O1", "--startup-file=no", "--threads=1",
    "-C", "x86-64", "../definition/tools/export.jl", "--batch", src, dir);
  console.error(report.split("\n")[0]);
  assert(/\b0 programs left out\b/.test(report));
  images[name] = dir + "/" + name + "Image.antt";
}
const needed = lot().filter(r => ranks.includes(r.rank)).map(r => r.suite);
const path = encodeImages([...new Set([...probes, ...needed])]);
for (const name of probes) copyFileSync(images[name], path + "/" + name + "Image.antt");
console.log(path);

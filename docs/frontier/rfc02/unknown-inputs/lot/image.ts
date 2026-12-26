// From unknown-inputs, run bun lot/image.ts acotd. Use the same Julia
// options and reject the same missing probes as the main workflow.
import { readFileSync, writeFileSync } from "node:fs";
import { exportBatch, prepareProject } from "../workflow";

const work = process.env.EVAL_WORK;
const name = process.argv[2] ?? "";
if (!work || !/^[a-z][a-z0-9]*$/.test(name)) throw Error("set EVAL_WORK and pass one probe basename");
const image = "Lot" + name[0]!.toUpperCase() + name.slice(1) + "Image";
prepareProject();
const raw = exportBatch(work, "lot/" + name + ".jl");
// The exporter records its own absolute paths in comments. For recorded
// queries it also stores toy.jl as text in the source location of a frame.
// Use the same relative location on every checkout, including its bytes.
const toy = "definition/tools/toy.jl";
const code = raw.replace(/~?\/[^'\s]*\/definition\/tools\/(export|toy)\.jl/g, "definition/tools/$1.jl")
  .replace(/'\/[^'\n]*\/definition\/tools\/toy·jl'/g, "'definition/tools/toy·jl'")
  .replace(/^'definition\/tools\/toy·jl' = .*$/m, "'definition/tools/toy·jl' = [ " + [...new TextEncoder().encode(toy)].join(", ") + " ]");
if (/\/home\/|~\/|\/tmp\//.test(code)) throw Error("local path in " + image);
const path = "src/" + image + ".antt";
if (await Bun.file(path).exists() && !readFileSync(path, "utf8").startsWith("-- Small programs"))
  throw Error("refusing to replace " + path);
writeFileSync(path, code);
const index = "src/Lib.antt", lib = readFileSync(index, "utf8");
if (!lib.includes("pub mod " + image + "\n")) writeFileSync(index, lib + "pub mod " + image + "\n");
console.log(image, code.split("\n")[3]);

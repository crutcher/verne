import { readFileSync } from "node:fs";
import { join } from "node:path";
import { program } from "../base-methods/loop";
import { certify } from "./certify";

const read = (file: string) => readFileSync(join(import.meta.dir, file), "utf8");
export const cases = read("cases.tsv").trimEnd().split("\n").slice(1).map(line => line.split("\t")[0]!);
// The original twelve keep their published measurements. The extra
// case exercises all three shifts in the checked implementation.
export const verifiedCases = [...cases, "shifts"];
export function emit(id: string, include: (name: string, text: string) => void,
    listing = read("bench/ir/" + id + ".txt"), input = read("cases/" + id + ".jl")) {
  const name = "Loop" + id;
  const source = program(input);
  // Reuse parsing, single-statement installation, call dispatch and
  // transfer to the actual prelude. Omit the old big-step sum driver.
  const base = read("../base-methods/LoopSource.antt");
  const end = base.indexOf("abbrev pub Old");
  const start = base.indexOf("abbrev pub value");
  const stop = base.indexOf("pub standard");
  if (end < 0 || start <= end || stop <= start) throw Error("Unknown LoopSource template");
  const template = base.slice(0, end) + base.slice(start, stop);
  include(name + "Program", source.replace("mod Program", "mod " + name + "Program"));
  include(name + "Source", template.replace("mod LoopSource", "mod " + name + "Source")
    .replace("Rattle.Program", "Rattle." + name + "Program"));
  const certificate = certify(name, listing);
  include(name, certificate);
  return name;
}

// Obtain exact closed Code patterns from the same quotation as the
// interpreter. Stage the encoders and all normal forms under EVAL_WORK.
import { appendFileSync, writeFileSync } from "node:fs";
import { encoder, run } from "./prepare";

const terms = {
  reference: "qWritten_written_ref",
  quotient: "qBits_sdiv", remainder: "qBits_srem",
  nth: "qLists_nth natT", replace: "qLists_set natT", fill: "qLists_all_of natT",
  each: "qLists_each natT natT", size: "qRattleIeee_Round_size",
  trailing: "qRattleIeee_Round_count_trailing_zeros", number: "qFloats_of_number",
};
export function forms() {
  const dir = encoder();
  appendFileSync(dir + "/src/Lib.antt", "pub mod Shapes\n");
  writeFileSync(dir + "/src/Shapes.antt", `from machine.Core use Code
from terms.Term use natT
from own.Written0 use qWritten_written_ref
from own.Intrinsic1 use qBits_sdiv, qBits_srem
from own.First use qLists_nth
from own.Perform0 use qLists_set
from own.Move0 use qLists_all_of
from own.Intrinsic0 use qLists_each, qRattleIeee_Round_size, qRattleIeee_Round_count_trailing_zeros
from own.Intrinsic19 use qFloats_of_number

${Object.entries(terms).map(([name, t]) => "abbrev pub " + name + " : Code\n" + name + " = (" + t + ").code\n").join("\n")}`);
  for (const name of Object.keys(terms)) {
    const result = run(dir, process.env.ANTT ?? "antt", "nf", "-j", "1", "--process-memory", "4GiB",
      "--shared", "--whole", "src/Shapes.antt", name);
    writeFileSync(dir + "/work/" + name, result + "\n");
  }
  return dir + "/work";
}
if (import.meta.main) console.log(forms());

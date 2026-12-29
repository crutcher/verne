import { mkdirSync, readFileSync, readdirSync, writeFileSync, cpSync } from "node:fs";
import { resolve } from "node:path";

// Reuse proofs as templates. Every changed machine path is checked again
// from the definitions. The common arithmetic theorem remains an import.
const here = import.meta.dir;
const rfc = resolve(here, "../..");
const dir = resolve(process.argv[2]!);
const rattle = process.env.RATTLE!;
const lib = rattle + "/antt/lib", logic = rattle + "/rattle/logic/semantics";
const mounts = { std: lib, native: lib + "/native", text: lib + "/native-text",
  RattleIeee: logic + "/ieee", RattleIntegers: logic + "/integers", RattleSep: logic + "/../sep" };
for (const [name, folder] of [["julia", "definition"], ["unknown", "unknown-inputs"], ["repair", ""]] as const) {
  const base = dir + "/" + name;
  mkdirSync(base, { recursive: true });
  if (folder) cpSync(rfc + "/" + folder + "/src", base + "/src", { recursive: true });
  if (!folder) mkdirSync(base + "/src", { recursive: true });
  writeFileSync(base + "/antt-project.json", JSON.stringify({ name,
    mounts: {...mounts, ...(name !== "julia" ? {julia: dir + "/julia"} : {}),
             ...(name === "repair" ? {unknown: dir + "/unknown"} : {})},
    "native-extensions": ["nat", "char", "string"]}));
}
const read = (file: string) => readFileSync(file, "utf8");
const template = (name: string) => read(rfc + "/unknown-inputs/src/" + name + ".antt");
const modules: string[] = [];
function emit(name: string, source: string) {
  modules.push("pub mod " + name);
  writeFileSync(dir + "/repair/src/" + name + ".antt", source);
}
for (const f of readdirSync(here + "/src").sort())
  if (f.endsWith(".antt")) emit(f.slice(0, -5), read(here + "/src/" + f));
emit("MethodImage", read(dir + "/MethodImage.antt"));

// Reuse the former loop rule with two extra local slots. The old head
// was at 15 in a 47-statement body. Here it is at 71 in a 103-statement
// body. Each iteration still uses exactly the same sequence of tests.
// Before the loop, PC 54 skips the former launch and skip (two moves)
// and performs four extra reads. That changes the first count by two.
const inner = template("BaseInner");
const cut = (s: string, from: string, to: string) => {
  const i = s.indexOf(from), j = s.indexOf(to, i + 1);
  if (i < 0 || j < 0) throw Error("missing proof fragment " + from);
  return s.slice(i, j);
};
const paths = cut(inner, "abbrev pub ticks15", "-- The caller") +
  cut(inner, "pub path15", "pub from15_is") +
  cut(inner, "pub measured", "pub computed");
// In this build the shift calls reach their next tests twelve moves
// earlier. Adjust both test offsets and the inclusive path lengths.
const proof = paths.replaceAll("289", "277").replaceAll("290", "278")
  .replaceAll("236", "224").replaceAll("237", "225");
emit("Loop", `-- Generated from BaseInner. The old plain function and its fuel still apply.
from Prim.Native.Nat use suc, zero, ℕ, ◌+◌
from native.Bool use eqb
from std.Bool use cond, false, true
from std.Option use none, some
from std.Path use ap, refl, ◌≡◌
from julia.State use Cell, Val, bits, empty, named
from unknown.Common use i, moved
from unknown.Local use Cells, vals_of
from unknown.BaseNumbers use low_zeros, ashr, shl, neg, flipsign, sub, sle, slt, up, below_zero
from unknown.BaseInner use plain, from15
from unknown.Paths use charge, arrive, fork, empty_case
from unknown.Reads use after_test
from repair.Fixed use at71, entry, result

` + proof.replaceAll("(Post w g)", "result")
  .replaceAll("at15 (inside w g ain0 bin0)", "at71 x y")
  .replaceAll("calls_in image w g (fn 117) [ i ain0, i bin0 ]", "entry x y ain0 bin0 c")
  .replaceAll("(w : Rest) (g : Frame) (ain0 bin0 : ℕ)", "(x y : ℕ)")
  .replaceAll("pub measured : (f : ℕ) (x y : ℕ)", "pub measured : (f x y ain0 bin0 : ℕ) (c : Cells 103)")
  .replaceAll("measured f w g ain0 bin0", "measured f x y ain0 bin0 c")
  .replaceAll("w g ain0 bin0", "x y").replaceAll("path15", "path71")
  .replaceAll(" 47", " 103").replaceAll(" 42", " 44").replaceAll("(42", "(44").replaceAll("moved 41 ", "moved 43 "));

// Keep the contents and declared fields in the exceptional postconditions.
const errors = template("BaseErrors");
emit("Errors", errors.replace(cut(errors, "abbrev pub call", "abbrev literal"), "")
  .replace("from unknown.BaseCommon use i, start", "from unknown.Common use i"));

// The zero tests are those of the former outer gcd method. Four new
// operations precede the first test. Exceptional paths cost six more moves.
const outer = template("BaseOuter");
emit("Zero", (cut(outer, "from Prim.Native.Nat", "  end_sfftfc") + outer.slice(outer.indexOf("pub left_zero")))
  .replace("from unknown.BaseErrors use M, call,", "from repair.Fixed use call\nfrom repair.Errors use M,")
  .replace(/from unknown.BaseCalls use .+/, "from unknown.BaseCalls use Site, launch_in, main, within, Returns_in, delivered_in, hop, Reaches\nfrom repair.MethodImage use image")
  .replaceAll("launch p 113", "launch_in image p 114")
  .replaceAll("Returns 113", "Returns_in image 114")
  .replaceAll("delivered p ", "delivered_in image p ")
  .replaceAll("moved 7 (launch", "moved 11 (launch").replaceAll("hop 8 (launch", "hop 12 (launch")
  .replace("= (92,", "= (98,").replace("= (99,", "= (105,").replace("= (96,", "= (102,"));

// The tag's freshly lowered body has no leading skip instruction.
// Here fuel exhaustion also carries a claim about the real machine.
emit("Rc2Image", read(dir + "/Rc2Image.antt"));
emit("OldLoop", `from Prim.Native.Nat use suc, zero, ℕ, ◌+◌
from native.Bool use eqb
from std.Bool use cond, false, true
from std.Option use Option, none, some
from std.Path use ap, refl, sym, ◌≡◌
from julia.State use Cell, Val, bits, empty, named
from unknown.Common use i, moved
from unknown.Local use Cells, vals_of
from unknown.BaseNumbers use low_zeros, ashr, shl, neg, flipsign, sub, sle, slt, up, below_zero
from unknown.BaseInner use plain, from15
from unknown.Paths use charge
from unknown.Reads use after_test
from repair.Old use old, report, at14, arrive, fork

` + proof.replaceAll("(Post w g)", "report")
  .replaceAll("at15 (inside w g ain0 bin0)", "at14")
  .replaceAll("calls_in image w g (fn 117) [ i ain0, i bin0 ]", "old ain0 bin0")
  .replaceAll("(w : Rest) (g : Frame) (ain0 bin0 : ℕ) ", "")
  .replaceAll("pub measured : (f : ℕ)", "pub measured : (f ain0 bin0 : ℕ)")
  .replaceAll("measured f w g ain0 bin0", "measured f ain0 bin0")
  .replaceAll("w g ain0 bin0 ", "").replaceAll("path15", "path14")
  .replaceAll("(z : Val)", "(z : Option Val)").replaceAll("≡ some z → report", "≡ z → report")
  .replaceAll("empty_case z eq", "rw (sym eq) refl")
  .replaceAll(" 47", " 46").replaceAll(" 42", " 41").replaceAll("(42", "(41").replaceAll("moved 41 ", "moved 40 "));

writeFileSync(dir + "/repair/src/Lib.antt", modules.join("\n") + "\n");

// The display forms used by the source proofs. Run bun test crates/verne/eval/prelude.test.ts.
import { expect, test } from "bun:test";
import { statement } from "./prelude.ts";

test("the equality function read and its later call use different operands", () => {
  expect(statement("Base.==")).toBe('atom (global base (bytes "=="))');
  expect(statement("%2(%3, %4)")).toBe("call [ ssa 2, ssa 3, ssa 4 ]");
});

test("the two paths of first retain their targets, literals and slots", () => {
  expect(statement("goto #17 if not %9")).toBe("gotoifnot (ssa 9) 17");
  expect(statement("%12(String(collection must be non-empty))"))
    .toBe('call [ ssa 12, literal (str (bytes "collection must be non-empty")) ]');
  expect(statement("_4 = false")).toBe("assign (to_slot 4) (rhs_atom (literal (bool false)))");
  expect(statement("Base.getindex(%19, Int64(0x1))"))
    .toBe('call [ global base (bytes "getindex"), ssa 19, literal (int 1) ]');
  expect(statement("return %20")).toBe("ret (ssa 20)");
});

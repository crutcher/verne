// Tests of tools/typescript/lib/julia_tests_narrow.ts (#2924): narrowing a refusal inside a program's `let` block.
import { expect, test } from "bun:test";
import { type CutRun, cutBefore, cuts, narrow } from "../lib/julia_tests_narrow.ts";
import { refusedAsBlock } from "./julia_tests.ts";

// test/numbers.jl:107's program, as the extractor writes it (its header comment left out).
const PROGRAM = `using Test
let
    Top(T, op, x, y) = op(T.(x), T.(y))
    _compare(x, y) = x == y
    f(x) = [x,
    x]
    for T in (Float16, Float32)
        (==) = Top(T,_compare)
        let operand_1 = (minmax(3., 5.))
            println(repr(operand_1))
        end
    end
end
println("after")
`;

test("cuts: each line of the block a statement may start on, past continuation lines' and keywords' own", () => {
  // Line 6 (`    x]`) continues `f(x) = [x,` but is indented as a statement: it is a cut, which won't parse.
  expect(cuts(PROGRAM, 2)).toEqual({ starts: [3, 4, 5, 6, 7, 8, 9, 10], close: 13 });
  // Not a block's first line, or a block that never ends.
  expect(cuts(PROGRAM, 3)).toBeNull();
  expect(cuts("let\n    x = 1\n", 1)).toBeNull();
});

test("cutBefore closes every frame open at the cut", () => {
  expect(cutBefore(PROGRAM, 9)).toBe("using Test\nlet\n    Top(T, op, x, y) = op(T.(x), T.(y))\n    _compare(x, y) = x == y\n    f(x) = [x,\n    x]\n    for T in (Float16, Float32)\n        (==) = Top(T,_compare)\n    end\nend\n");
  expect(cutBefore(PROGRAM, 3)).toBe("using Test\nlet\nend\n");
});

/** A run that refuses once the program holds `needle`, and doesn't parse when `f(x) = [x,` is cut off from its end. */
const refusesWith =
  (needle: string, seen: string[] = []) =>
  async (cut: string): Promise<CutRun> => {
    seen.push(cut);
    if (cut.includes("[x,\n") && !cut.includes("    x]")) return "parse";
    return cut.includes(needle) ? "same" : "other";
  };

test("narrow names the first statement whose cut refuses: an assignment inside the loop", async () => {
  expect(await narrow(PROGRAM, 2, refusesWith("(==) = Top"))).toBe("(==) = Top(T,_compare)");
});

test("narrow names a statement that runs over lines by its first line, past the cut inside it", async () => {
  expect(await narrow(PROGRAM, 2, refusesWith("    x]"))).toBe("f(x) = [x,");
});

test("narrow names a frame's header when the frame refuses with its body empty", async () => {
  expect(await narrow(PROGRAM, 2, refusesWith("for T in"))).toBe("for T in (Float16, Float32)");
});

test("narrow names the last statement when only the whole block refuses, and stops at the first refusing cut", async () => {
  const seen: string[] = [];
  expect(await narrow(PROGRAM, 2, refusesWith('println(repr(operand_1))\n        end\n    end\nend\n', seen))).toBe("println(repr(operand_1))");
  expect(seen.length).toBe(9);
  expect(seen.at(-1)).toBe(PROGRAM.split("\n").slice(0, 13).join("\n") + "\n");
});

test("narrow names nothing when no cut refuses, or the empty block already does", async () => {
  expect(await narrow(PROGRAM, 2, async () => "other")).toBeNull();
  expect(await narrow(PROGRAM, 2, async () => "same")).toBeNull();
  expect(await narrow(PROGRAM, 3, async () => "same")).toBeNull();
});

test("refusedAsBlock: a bare refusal in the statement at the block's line only", () => {
  const o = (status: string, exception: string, at: string) => ({ status, stdout: "", timedOut: false, dev: { exception, at } });
  expect(refusedAsBlock(o("not supported by verne yet", "Unsupported", "/x/p.cut.jl:2"), 2)).toBe(true);
  expect(refusedAsBlock(o("not supported by verne yet [R2500]", "Unsupported(2500)", "/x/p.cut.jl:2"), 2)).toBe(false);
  expect(refusedAsBlock(o("not supported by verne yet", "Unsupported", "/x/p.cut.jl:12"), 2)).toBe(false);
  expect(refusedAsBlock({ status: "ok", stdout: "", timedOut: false }, 2)).toBe(false);
});

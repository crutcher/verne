// Tests of tools/typescript/src/check_coverage.ts's AnTT writing (#2127; ported from
// tools/python/check_coverage_test.py, #1995).
import { expect, test } from "bun:test";
import { agreeFile, anttBytes, anttEnv, parseArgs, programs } from "./check_coverage.ts";

test("bytes escape and end in a newline", () => {
  expect(anttBytes('x = 1\nprint("a\\\\")')).toBe('x = 1\\nprint(\\"a\\\\\\\\\\")\\n');
});

test("env", () => {
  expect(anttEnv("")).toBe("[]");
  expect(anttEnv("x=Int,y=Bool")).toBe('(bytes "x", tint) ∷ (bytes "y", tbool) ∷ []');
});

test("the agree file has one proof a statement", () => {
  const text = agreeFile(["x = 1\n", "y\n"], [
    [1, 1, "", "Int"],
    [2, 1, "x=Int", "None"],
  ], 2);
  expect(text).toContain("pub a1-1 : chk_top 16 ([]) (nth p1 0) ≡ some tint");
  expect(text).toContain('pub a2-1 : chk_top 16 ((bytes "x", tint) ∷ []) (nth p2 0) ≡ some tnone');
  expect(text.split("= refl").length - 1).toBe(2);
});

test("the programs are M4's, each from its own seed", () => {
  // The first of the default run's (seed 1000), as the Python tool drew it from gen_m4_program.
  const [first, second] = programs(2, 1000n);
  expect(programs(1, 1001n)).toEqual([second as string]);
  expect(first).toBe("println(-9223372036854775808, 7, false); true<<(y = 9223372036854775807)\nprint((mod()))+false\ny = (false)\n");
  expect(parseArgs(["--programs", "5", "--seed=7", "--agree", "2"])).toEqual({ programs: 5, seed: 7n, agree: 2, rows: false });
  expect(() => parseArgs(["--programs", "x"])).toThrow("expected an integer");
});

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compareCode, fixed0, matchingBlocks, parseAnswer, scoreCase, statement, Tally, textHex, type V } from "./ir_parity.ts";

// ir_parity_test.py's tests, ported (#1967): reading and comparing, on answers written by hand.

const hexed = (text: string) => Buffer.from(text, "utf8").toString("hex");
const code = (names: string[], ...stmts: string[]): [string[], V[]] => [names, stmts.map(statement)];

describe("reading", () => {
  test("statements", () => {
    expect(statement("Base.+(_1, Int64(0x1))")).toEqual(["call", [["g", "Base", "+"], ["slot", 1], ["lit", "Int64(0x1)"]]]);
    expect(statement("_1 = %5")).toEqual(["assign", ["slot", 1], ["atom", ["ssa", 5]]]);
    expect(statement("Main.x = %3(%2)")).toEqual(["assign", ["g", "Main", "x"], ["call", [["ssa", 3], ["ssa", 2]]]]);
    expect(statement("goto #7 if not %3")).toEqual(["gotoifnot", ["ssa", 3], ["label", 7]]);
    expect(statement("goto #2")).toEqual(["goto", ["label", 2]]);
    expect(statement("return nothing")).toEqual(["return", ["lit", "nothing"]]);
    expect(statement("Core.svec()")).toEqual(["call", [["g", "Core", "svec"]]]);
  });

  test("a literal is no call", () => {
    expect(statement("Int64(0x1)")).toEqual(["atom", ["lit", "Int64(0x1)"]]);
    expect(statement("Tuple(Int64(0x1), true)")).toEqual(["atom", ["lit", "Tuple(Int64(0x1), true)"]]);
  });

  test("verne's forms read as Julia's calls", () => {
    expect(statement("declare_function f")).toEqual(statement("Core.define_method(Main, :f)"));
  });

  test("a method's static parameters (#1236)", () => {
    expect(statement("define_method f(%3) body #1")).toEqual(["define_method", ["g", "Main", "f"], [["ssa", 3]], []]);
    expect(statement("define_method f(%3, %4) where {%1, %2} body #1")).toEqual(["define_method", ["g", "Main", "f"], [["ssa", 3], ["ssa", 4]], [["ssa", 1], ["ssa", 2]]]);
    expect(statement("static_parameter 2")).toEqual(["static_parameter", 2]);
  });

  test("a try's statements (#2091)", () => {
    expect(statement("enter #6")).toEqual(["enter", ["label", 6]]);
    expect(statement("leave %6, %4")).toEqual(["leave", [["ssa", 6], ["ssa", 4]]]);
    expect(statement("pop_exception %1")).toEqual(["pop_exception", ["ssa", 1]]);
    expect(statement("the_exception")).toEqual(["the_exception"]);
  });

  test("Julia's exprs", () => {
    expect((statement("$(meta)(:nkw, Int64(0x1))") as V[])[0]).toBe("expr");
  });

  test("answers", () => {
    const [codes, error] = parseAnswer(hexed("top\nslots a,\nMain.f\nreturn %1\nbody\nslots #self#\nreturn nothing\nerror\n")) ?? [[], false];
    expect(codes).toEqual([["top", ["a", ""], ["Main.f", "return %1"]], ["body", ["#self#"], ["return nothing"]]]);
    expect(error).toBe(true);
    expect(parseAnswer("error")).toBeNull();
  });

  test("a program as the driver's operand: its bytes as one number", () => {
    expect(textHex("")).toBe("0");
    expect(textHex("\n1")).toBe("a31");
    expect(textHex("÷")).toBe("c3b7");
  });
});

describe("comparing", () => {
  test("matching blocks are difflib's", () => {
    const cases = JSON.parse(readFileSync(join(import.meta.dir, "ir_parity_testdata/matching_blocks.json"), "utf8")) as [string, string, number[][]][];
    for (const [a, b, want] of cases) expect(matchingBlocks([...a], [...b])).toEqual(want as [number, number, number][]);
  });

  test("renumbered code is the same", () => {
    const j = code(["tmp"], "latestworld", "Main.f", "_1 = %2(Int64(0x1))", "_1", "return %4");
    const v = code([""], "Main.f", "_1 = %1(Int64(0x1))", "_1", "return %3");
    expect(compareCode(j, v).length).toBe(4);
  });

  test("an SSA value must name the paired statement", () => {
    expect(compareCode(code([], "Main.f", "Main.g", "%1(Int64(0x1))"), code([], "Main.f", "Main.g", "%2(Int64(0x1))"))).toEqual([[0, 0], [1, 1]]);
  });

  test("an operand made by a rejected statement is no match", () => {
    // #1615: the second calls don't pair (their slots can't pair one to one), so the two `%2`s differ.
    const f: V = ["g", "Main", "f"];
    const raw = (k: number): [string[], V[]] => [["#self#", "", ""], [["call", [f, ["slot", 2]]], ["call", [f, ["slot", k]]], ["return", ["ssa", 2]]]];
    expect(compareCode(raw(3), raw(2))).toEqual([[0, 0]]);
    expect(compareCode(raw(3), raw(3))).toEqual([[0, 0], [1, 1], [2, 2]]);
  });

  test("a jump to a rejected statement falls through to the next pair", () => {
    const j = code(["", ""], "goto #3", "_1 = true", "_2 = true", "return %3");
    const v = code([""], "goto #3", "_1 = true", "_1 = true", "return %3");
    expect(compareCode(j, v)).toEqual([[0, 0], [1, 1]]);
  });

  test("named slots compare by name", () => {
    expect(compareCode(code(["a"], "_1"), code(["b"], "_1"))).toEqual([]);
    expect(compareCode(code(["", "a"], "_2"), code(["a"], "_1"))).toEqual([[0, 0]]);
  });

  test("temporaries pair one to one", () => {
    expect(compareCode(code(["", ""], "_1 = true", "_2 = true"), code([""], "_1 = true", "_1 = true")).length).toBe(1);
  });

  test("a jump must land where the other's does", () => {
    expect(compareCode(code([], "goto #3", "Main.f", "Main.g", "return nothing"), code([], "goto #2", "Main.f", "Main.g", "return nothing")).length).toBe(3);
    // Past a statement only Julia has, it lands at the same pair.
    expect(compareCode(code([], "goto #3", "Main.f", "latestworld", "Main.g"), code([], "goto #3", "Main.f", "Main.g")).length).toBe(3);
  });
});

describe("scoring", () => {
  test("a case", () => {
    const t = new Tally();
    const p = scoreCase(t, hexed("top\nslots \nlatestworld\nMain.f\nreturn %2\n"), hexed("top\nslots \nMain.f\nreturn %1\n"), false);
    expect(p).toBeCloseTo(2 / 3);
    expect([...t.juliaGap.counts]).toEqual([["latestworld", 1]]);
    expect(t.sameSlots).toBe(1);
  });

  test("a rejected operand scores below parity", () => {
    const t = new Tally();
    const jans = hexed("top\nslots #self#,,\nMain.f(_2)\nMain.f(_3)\nreturn %2\n");
    const vans = hexed("top\nslots #self#,,\nMain.f(_2)\nMain.f(_2)\nreturn %2\n");
    expect(scoreCase(t, jans, vans, false)).toBeCloseTo(1 / 3);
  });

  test("only the last statement", () => {
    const t = new Tally();
    const both = hexed("top\nslots \nMain.x = Int64(0x1)\nreturn Int64(0x1)\ntop\nslots \nMain.f\nreturn %1\n");
    expect(scoreCase(t, both, both, true)).toBe(1.0);
    expect(t.longer).toBe(2);
  });

  test("verne refusing scores nothing", () => {
    const t = new Tally();
    expect(scoreCase(t, hexed("top\nslots \nreturn nothing\n"), hexed("error\n"), false)).toBe(0.0);
    expect(t.refused).toBe(1);
  });

  test("Julia not lowering is not scored", () => {
    const t = new Tally();
    expect(scoreCase(t, "error", hexed("top\nslots \nreturn nothing\n"), false)).toBeNull();
    expect([t.cases, t.juliaErrors]).toEqual([0, 1]);
  });

  test("percentages round a tie to even, as Python's format", () => {
    expect([12.5, 13.5, 0.5, 66.66666666666667, 99.5].map(fixed0)).toEqual(["12", "14", "0", "67", "100"]);
  });
});

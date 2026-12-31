import { expect, test } from "bun:test";
import { rank, readAnswer, totals } from "./asks.ts";

const hex = (s: string) => Buffer.from(s).toString("hex");

test("an answer is read: its statements, their reasons, and how the program ended", () => {
  const a = readAnswer(`0,0,0,0,defines-method:-:0 1,2,1,0 0,0,0,0,calls-builtin:${hex("println")}:1 !`);
  expect(a.end).toBe("stopped");
  expect(a.statements.map((s) => [s.bodies, s.sums, s.gone, s.reasons.length])).toEqual([
    [0, 0, 0, 1],
    [1, 2, 1, 0],
    [0, 0, 0, 1],
  ]);
  expect(a.statements[2]!.reasons[0]).toEqual({ kind: "calls-builtin", name: "println", inside: true });
  expect(readAnswer("error")).toEqual({ statements: [], end: "none" });
});

test("the reasons are ranked, with the statements where one stands alone", () => {
  const p = hex("println");
  const answers = new Map([
    ["a.jl", readAnswer(`0,0,0,0,calls-builtin:${p}:0,latestworld:-:0 0,0,0,0`)],
    ["b.jl", readAnswer(`0,0,0,0,calls-builtin:${p}:0`)],
  ]);
  const [first, second] = rank(answers, false);
  expect(first).toEqual({ reason: "calls-builtin", statements: 2, alone: 1, programs: 2, example: "b.jl statement 1" });
  expect(second).toEqual({ reason: "latestworld", statements: 1, alone: 0, programs: 1, example: "a.jl statement 1" });
  expect(rank(answers, true)[0]!.reason).toBe("calls-builtin println");
  expect(totals(answers)).toMatchObject({ programs: 2, statements: 3, yes: 1, sums_gone: 0 });
});

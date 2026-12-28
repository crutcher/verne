// Tests of lib/verne_dev.ts: reading verne's development mode (#2879).
import { expect, test } from "bun:test";
import { BLOCKER_WIDTH, devBlocker, devBlockerOf, devNote, refusalDetail, stopNameOf, UNNAMED } from "../lib/verne_dev.ts";

const REPORT = "ERROR: LoadError: not supported by verne yet\nin expression starting at /tmp/a:b.jl:2\n";

test("devNote reads each line of the mode after the report", () => {
  const stderr =
    REPORT +
    "verne dev: evaluator: machine\n" +
    "verne dev: exception: Unsupported\n" +
    "verne dev: refusal with no code: a bare `Unsupported` (#2544)\n" +
    "verne dev: at /tmp/a:b.jl:2: r = Ref(1)\n";
  expect(devNote(stderr)).toEqual({
    evaluator: "machine",
    exception: "Unsupported",
    refusal: "with no code: a bare `Unsupported` (#2544)",
    at: "/tmp/a:b.jl:2",
    statement: "r = Ref(1)",
  });
});

test("devNote is undefined without the mode, and keeps a place whose file wasn't read", () => {
  expect(devNote(REPORT)).toBeUndefined();
  expect(devNote("verne dev: at /tmp/a.jl:7\n")).toEqual({ at: "/tmp/a.jl:7" });
});

test("devBlocker names a telling exception first, then the statement, folded and cut", () => {
  expect(devBlocker({ exception: "BoundsError(1)", statement: "f()" })).toBe("exception:BoundsError(1)");
  expect(devBlocker({ exception: "Unsupported", statement: "  f(\tx)  " })).toBe("at:f( x)");
  expect(devBlocker({ exception: "Unsupported(2500)", statement: "g()" })).toBe("at:g()");
  expect(devBlocker({ exception: "Unsupported" })).toBeNull();
  expect(devBlocker({ exception: "Unsupported", statement: "let" })).toBeNull();
  expect(devBlocker({ exception: "Unsupported", statement: " begin " })).toBeNull();
  expect(devBlocker({ exception: "Unsupported", statement: "let x = f()" })).toBe("at:let x = f()");
  expect(devBlocker(undefined)).toBeNull();
  const long = devBlocker({ statement: "x".repeat(200) }) ?? "";
  expect(long).toHaveLength("at:".length + BLOCKER_WIDTH);
  expect(long.endsWith("…")).toBe(true);
});

test("refusalDetail adds the blocker to an unnamed refusal only, and devBlockerOf reads it back", () => {
  const note = { exception: "Unsupported", statement: "r = Ref(1)" };
  expect(refusalDetail(UNNAMED, note)).toBe("(unnamed) | at:r = Ref(1)");
  expect(refusalDetail("[R3001]", note)).toBe("[R3001]");
  expect(refusalDetail(UNNAMED, undefined)).toBe(UNNAMED);
  expect(devBlockerOf(refusalDetail(UNNAMED, note))).toBe("at:r = Ref(1)");
  expect(devBlockerOf("[R3001]")).toBeNull();
  expect(devBlockerOf(UNNAMED)).toBeNull();
});

test("a stop's short name: the refusal's code, else the exception, else the error line", () => {
  expect(stopNameOf({ refusal: "R2500 eval.eval.base_value.export (x): y", exception: "Unsupported(2500)" })).toBe("R2500");
  expect(stopNameOf({ refusal: "with no code: x", exception: "BoundsError(…)" })).toBe("BoundsError(…)");
  expect(stopNameOf(undefined, "ERROR: timed out")).toBe("ERROR: timed out");
  expect(stopNameOf(undefined)).toBe("");
});

// Tests of tools/typescript/src/scan.ts (#4097): reading the scan driver's answers, each statement's
// outcome, and the report's counts and reach, on stand-in codes.
import { expect, test } from "bun:test";
import { type Code, components, libraryOf, outcomeOf, parseScan, report, tsv } from "./scan.ts";

const hex = (s: string) => Buffer.from(s, "utf8").toString("hex");

test("parseScan reads a top-level code and a body, with sites and callees", () => {
  // The driver's answer to `f(x) = g(x)` (scan_driver's own test records it).
  const line = hex("top - 6 0 0 tail=- calls=-\nbody 66 4 0 0 tail=3@Main:67 calls=Main:67\n");
  const got = parseScan(line, "a.jl", "7")!;
  expect(got).toHaveLength(2);
  expect(got[0]).toEqual({ file: "a.jl", stmt: "7", kind: "top", name: "", stmts: 6, dynamic: 0, refused: 0, sites: { tail: [] }, targets: { tail: [] }, calls: [] });
  expect(got[1]).toEqual({ file: "a.jl", stmt: "7", kind: "body", name: "f", stmts: 4, dynamic: 0, refused: 0, sites: { tail: [3] }, targets: { tail: ["Main.g"] }, calls: ["Main.g"] });
});

test("parseScan gives null for a statement that doesn't lower or an answer that doesn't read", () => {
  expect(parseScan("error", "a.jl", "1")).toBeNull();
  expect(parseScan("none", "a.jl", "1")).toBeNull();
  expect(parseScan(hex("error\n"), "a.jl", "1")).toBeNull();
  expect(parseScan(hex("top - 6\n"), "a.jl", "1")).toBeNull();
  expect(parseScan("zz", "a.jl", "1")).toBeNull();
});

test("outcomeOf counts as the inventory does: a refusal stub or a foreign call is refused", () => {
  const c = (refused: number): Code => ({ file: "", stmt: "", kind: "top", name: "", stmts: 1, dynamic: 0, refused, sites: {}, targets: {}, calls: [] });
  expect(outcomeOf([c(0)], false, "head:call")).toBe("lowers");
  expect(outcomeOf([c(0), c(1)], false, "head:call")).toBe("refused");
  expect(outcomeOf([c(0)], false, "head:call call:ccall")).toBe("refused");
  expect(outcomeOf(null, false, "")).toBe("error");
  expect(outcomeOf(null, true, "")).toBe("timeout");
});

test("libraryOf names Base and stdlib's packages as the console does", () => {
  expect(libraryOf("base", "base/int.jl")).toEqual({ name: "Base", sets: ["base"] });
  expect(libraryOf("stdlib", "stdlib/Dates/src/types.jl")).toEqual({ name: "Dates", sets: ["stdlib"] });
});

test("report counts sites, callers and reach by name, and the denominator", () => {
  const code = (file: string, kind: "top" | "body", name: string, sites: number[], calls: string[], dynamic = 0): Code =>
    ({ file, stmt: "1", kind, name, stmts: 5, dynamic, refused: 0, sites: { tail: sites }, targets: { tail: sites.map(() => calls[0] ?? "") }, calls });
  const r = report("tail", [
    {
      root: "base",
      stmts: [["base/a.jl", "1", "lowers"], ["base/a.jl", "2", "lowers"], ["base/a.jl", "3", "error"]],
      codes: [
        code("base/a.jl", "body", "f", [3], ["Main.g"]),
        code("base/a.jl", "body", "g", [], ["Main.f", "Main.+"], 1),
        code("base/a.jl", "body", "h", [], ["Main.g"]),
        code("base/a.jl", "top", "", [], []),
      ],
    },
    {
      root: "stdlib",
      stmts: [["stdlib/P/src/p.jl", "1", "refused"]],
      codes: [code("stdlib/P/src/p.jl", "body", "p", [], ["Main.f"])],
    },
  ], "2026-12-30", "abc");
  expect(r.coverage.statements).toBe(4);
  expect(r.coverage.lowers).toBe(2);
  expect(r.coverage.refused).toBe(1);
  expect(r.coverage.codes).toBe(5);
  expect(r.coverage.sites).toBe(1);
  expect(r.coverage.site_bodies).toBe(1);
  // g and p call f, the only name with a site.
  expect(r.coverage.callers).toBe(2);
  // f (calls g, which reaches f), g and p reach it; h reaches it through g; the top-level code doesn't.
  expect(r.coverage.reach).toBe(4);
  expect(r.coverage.calls).toBe(6);
  expect(r.coverage.dynamic).toBe(1);
  // Main.+ has no corpus body.
  expect(r.coverage.resolved).toBe(4);
  expect(r.sets.map((s) => [s.id, s.libraries, s.sites, s.callers])).toEqual([["base", 1, 1, 1], ["stdlib", 1, 0, 1]]);
  expect(r.libraries.map((l) => l.name)).toEqual(["Base", "P"]);
  expect(r.top).toEqual([{ name: "f", bodies: 1, sites: 1, callers: 2 }]);
  const lines = tsv(r).split("\n");
  expect(lines[0]).toStartWith("kind\tname\tsets\tstatements\tlowers\trefused");
  expect(lines[1]).toStartWith("all\t*\t*\t4\t2\t1\t5");
});

test("components finds cycles of names, singletons included", () => {
  const g = new Map([["a", new Set(["b"])], ["b", new Set(["a", "c"])], ["c", new Set<string>()], ["d", new Set(["d"])]]);
  expect(components(g).map((c) => c.join(",")).sort()).toEqual(["a,b", "c", "d"]);
});

test("report counts self-recursive and mutually recursive tail sites", () => {
  const body = (name: string, targets: string[]): Code =>
    ({ file: "base/a.jl", stmt: "1", kind: "body", name, stmts: 5, dynamic: 0, refused: 0, sites: { tail: targets.map((_, k) => k + 1) }, targets: { tail: targets }, calls: targets.filter((t) => t !== "") });
  const r = report("tail", [{
    root: "base",
    stmts: [["base/a.jl", "1", "lowers"]],
    codes: [body("loop", ["Main.loop"]), body("even", ["Main.odd"]), body("odd", ["Main.even", ""]), body("leaf", ["Main.length"])],
  }], "2026-12-30", "abc");
  expect([r.coverage.self_sites, r.coverage.self_bodies]).toEqual([1, 1]);
  expect([r.coverage.cycle_sites, r.coverage.cycle_bodies]).toEqual([3, 3]);
  expect(r.coverage.dynamic_sites).toBe(1);
  expect(r.cycles).toEqual([["even", "odd"]]);
});

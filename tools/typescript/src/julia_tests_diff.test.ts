// Tests of tools/typescript/lib/julia_tests_diff.ts and julia_tests.ts's before/after commands (#2924).
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  diffExtracts,
  diffReports,
  formatExtractDiff,
  formatIndex,
  formatReportDiff,
  type IndexRow,
  onCommonFiles,
  parseIndex,
  parseReport,
  type ReportRow,
} from "../lib/julia_tests_diff.ts";
import { main, metaBeside, parseArgs } from "./julia_tests.ts";

const ix = (id: string, hash: string, skip = ""): IndexRow => ({ id, hash, skip });
const rr = (id: string, verdict: string, detail = ""): ReportRow => ({ id, verdict, hash: "h", detail });

test("an index reads back as it was written, a skipped test's reason with it", () => {
  const rows = [ix("test/a.jl:1", "abc"), ix("test/a.jl:2", "-", "needs @eval")];
  expect(parseIndex(formatIndex(rows))).toEqual(rows);
});

test("a report's detail keeps its tabs", () => {
  expect(parseReport("test/a.jl:1\trefused\th\tx\ty\n")).toEqual([{ id: "test/a.jl:1", verdict: "refused", hash: "h", detail: "x\ty" }]);
});

test("two extracts: added, removed, changed, kept, newly skipped and newly extracted, per file", () => {
  const before = [ix("test/a.jl:1", "h1"), ix("test/a.jl:2", "h2"), ix("test/a.jl:3", "h3"), ix("test/b.jl:1", "h4"), ix("test/b.jl:2", "-", "why")];
  const after = [ix("test/a.jl:1", "h1"), ix("test/a.jl:2", "X"), ix("test/a.jl:4", "h5"), ix("test/b.jl:1", "-", "now"), ix("test/b.jl:2", "h6")];
  const d = diffExtracts(before, after);
  expect(d.total).toEqual({ file: "total", before: 4, after: 4, added: 1, removed: 1, changed: 1, same: 1, skipped: 1, unskipped: 1 });
  expect(d.rows.map((r) => r.file)).toEqual(["test/a.jl", "test/b.jl"]);
  expect(d.ids.get("changed")).toEqual(["test/a.jl:2"]);
  expect(d.ids.get("removed")).toEqual(["test/a.jl:3"]);
  expect(d.ids.get("skipped")).toEqual(["test/b.jl:1"]);
  expect(d.ids.get("unskipped")).toEqual(["test/b.jl:2"]);
  const text = formatExtractDiff(d, true);
  expect(text.split("\n")[0]).toBe("file\tbefore\tafter\tadded\tremoved\tchanged\tsame\tskipped\tunskipped");
  expect(text).toContain("test/a.jl\t3\t3\t1\t1\t1\t1\t0\t0");
  expect(text).toContain("changed:\n  test/a.jl:2");
});

test("an extract compared with itself lists no file, only the totals", () => {
  const rows = [ix("test/a.jl:1", "h1"), ix("test/a.jl:2", "-", "why")];
  const d = diffExtracts(rows, rows);
  expect(d.rows).toEqual([]);
  expect(formatExtractDiff(d)).toBe("file\tbefore\tafter\tadded\tremoved\tchanged\tsame\tskipped\tunskipped\ntotal\t1\t1\t0\t0\t0\t1\t0\t0\n");
});

test("two reports: totals, moves, blockers that changed, and the files that moved", () => {
  const before = [
    rr("test/a.jl:1", "refused", "(unnamed)"),
    rr("test/a.jl:2", "refused", "not supported by verne yet [R2500]"),
    rr("test/a.jl:3", "agree"),
    rr("test/b.jl:1", "refused", "not supported by verne yet [R2500]"),
  ];
  const after = [
    rr("test/a.jl:1", "agree"),
    rr("test/a.jl:2", "refused", "(unnamed) | at:using Dates"),
    rr("test/a.jl:3", "agree"),
    rr("test/b.jl:1", "refused", "not supported by verne yet [R2500]"),
    rr("test/b.jl:2", "differ"),
  ];
  const d = diffReports(before, after);
  expect(d.moves).toEqual([
    ["(none) → differ", 1],
    ["refused → agree", 1],
  ]);
  expect(d.ids.get("refused → agree")).toEqual(["test/a.jl:1"]);
  // test/a.jl:2 stays refused, but by another blocker: no move, and both blockers change.
  expect(d.blockers).toEqual([
    ["(no refusal code)", 1, 0],
    ["R2500", 2, 1],
    ["load:Dates", 0, 1],
  ]);
  expect(d.files.map((f) => [f.file, f.moved])).toEqual([
    ["test/a.jl", 1],
    ["test/b.jl", 1],
  ]);
  const text = formatReportDiff(d);
  expect(text).toContain("agree\t1 → 2 (+1)");
  expect(text).toContain("refused\t3 → 2 (-1)");
  expect(text).toContain("differ\t0 → 1 (+1)");
  // The verdicts come in VERDICT_ORDER: agree first, then differ, then refused.
  expect(text.indexOf("agree\t")).toBeLessThan(text.indexOf("differ\t"));
  expect(text.indexOf("differ\t")).toBeLessThan(text.indexOf("refused\t"));
  expect(text).toContain("file\tmoved\tagree\tdiffer\trefused\ntest/a.jl\t1\t1→2\t-\t2→1\ntest/b.jl\t1\t-\t0→1\t-");
});

test("the blockers listed stop at top, with how many more", () => {
  const before = Array.from({ length: 5 }, (_, i) => rr(`test/a.jl:${i}`, "refused", `not supported by verne yet [R${2500 + i}]`));
  const text = formatReportDiff(diffReports(before, []), 2);
  expect(text).toContain("  (3 more)");
});

test("parseArgs: flags, valued options and paths; an option with no value or an unknown one is a usage error", () => {
  const { flags, values, paths } = parseArgs(["--ids", "--report", "out.tsv", "test/a.jl", "--top", "5"]);
  expect([...flags]).toEqual(["--ids"]);
  expect(Object.fromEntries(values)).toEqual({ "--report": "out.tsv", "--top": "5" });
  expect(paths).toEqual(["test/a.jl"]);
  expect(() => parseArgs(["--report"])).toThrow("--report needs a value");
  expect(() => parseArgs(["--report", "--ids"])).toThrow("--report needs a value");
  expect(() => parseArgs(["--nope"])).toThrow("unknown option --nope");
});

test("a report's metadata goes beside it", () => {
  expect(metaBeside("/x/report.tsv")).toBe("/x/report.meta.json");
  expect(metaBeside("/x/before")).toBe("/x/before.meta.json");
});

test("diff reads two reports or two extracts from disk, and refuses one of each", async () => {
  const dir = mkdtempSync(join(tmpdir(), "julia-tests-diff-"));
  writeFileSync(join(dir, "a.tsv"), "test/a.jl:1\trefused\th\t(unnamed)\n");
  writeFileSync(join(dir, "b.tsv"), "test/a.jl:1\tagree\th\t\n");
  for (const e of ["x", "y"]) mkdirSync(join(dir, e));
  writeFileSync(join(dir, "x", "index.tsv"), "test/a.jl:1\th1\t\n");
  writeFileSync(join(dir, "y", "index.tsv"), "test/a.jl:1\th2\t\n");
  const logged: string[] = [];
  const log = console.log;
  const err = console.error;
  console.log = (s: string) => logged.push(s);
  console.error = (s: string) => logged.push(s);
  try {
    expect(await main(["diff", join(dir, "a.tsv"), join(dir, "b.tsv")])).toBe(0);
    expect(logged.pop()).toContain("refused → agree");
    expect(await main(["diff", join(dir, "x"), join(dir, "y"), "--ids"])).toBe(0);
    expect(logged.pop()).toContain("changed:\n  test/a.jl:1");
    expect(await main(["diff", join(dir, "a.tsv"), join(dir, "y")])).toBe(2);
    expect(logged.pop()).toContain("is a report and");
    expect(await main(["diff", join(dir, "a.tsv")])).toBe(2);
  } finally {
    console.log = log;
    console.error = err;
  }
});

test("onCommonFiles keeps the rows of the files both reports ran", () => {
  const [a, b] = onCommonFiles([rr("test/a.jl:1", "agree"), rr("test/b.jl:1", "agree")], [rr("test/a.jl:1", "refused"), rr("test/c.jl:1", "agree")]);
  expect(a.map((r) => r.id)).toEqual(["test/a.jl:1"]);
  expect(b.map((r) => r.id)).toEqual(["test/a.jl:1"]);
});

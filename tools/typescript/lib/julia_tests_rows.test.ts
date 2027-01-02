/** Tests of the rows that a count of Julia's tests keeps as it goes (`julia_tests_rows.ts`). */
import { expect, test } from "bun:test";
import { appendFileSync, existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatRow, type Head, inPart, joinRows, openRows, parsePart, parseRows, progressLine, type Row } from "./julia_tests_rows.ts";

const head = (key = "k", part: [number, number] = [1, 1]): Head => ({ key, total: 4, part, files: ["test/int.jl"] });
const row = (n: number, verdict = "agree", detail = ""): Row => ({ n, id: `test/int.jl:${n}`, verdict, hash: "h", ms: 5, detail });
const all = new Set([0, 1, 2, 3]);
const file = () => join(mkdtempSync(join(tmpdir(), "rows-")), "x.rows");

test("a count that was stopped goes on where it stopped, without the line that was cut off", () => {
  const path = file();
  const a = openRows(path, head(), all);
  expect(a.rows).toEqual([]);
  a.add(row(2, "wrong", "a\tb"));
  a.add(row(0));
  appendFileSync(path, formatRow(row(1)).slice(0, 12));
  const b = openRows(path, head(), all);
  expect(b.kept).toBeUndefined();
  expect(b.rows).toEqual([row(2, "wrong", "a\tb"), row(0)]);
  b.add(row(1));
  expect(parseRows(readFileSync(path)).rows.map((r) => r.n)).toEqual([2, 0, 1]);
});

test("another count, and one after a whole count, starts anew and keeps the older rows", () => {
  const path = file();
  openRows(path, head("one"), all).add(row(0));
  const b = openRows(path, head("two"), all);
  expect(b.rows).toEqual([]);
  expect(b.kept).toBe(`${path}.old`);
  expect(parseRows(readFileSync(`${path}.old`)).head?.key).toBe("one");
  for (const n of all) b.add(row(n));
  expect(openRows(path, head("two"), all).rows).toEqual([]);
  expect(parseRows(readFileSync(`${path}.old`)).rows.length).toBe(4);
  // Another part of the same count isn't this one's rest.
  const p = file();
  openRows(p, head("one", [1, 2]), all).add(row(0));
  expect(openRows(p, head("one", [2, 2]), all).rows).toEqual([]);
  expect(existsSync(`${p}.old`)).toBe(true);
});

test("each test is in exactly one part, and the parts are about the same size", () => {
  const ids = Array.from({ length: 4000 }, (_, i) => `test/int.jl:${i}`);
  const parts = [1, 2, 3, 4].map((k) => ids.filter((id) => inPart(id, [k, 4])));
  expect(new Set(parts.flat()).size).toBe(4000);
  expect(parts.flat().length).toBe(4000);
  for (const p of parts) expect(Math.abs(p.length - 1000)).toBeLessThan(150);
  expect(parsePart("2/4")).toEqual([2, 4]);
  for (const bad of ["0/4", "5/4", "2", "a/b"]) expect(() => parsePart(bad)).toThrow();
});

test("parts are joined in the count's order, what is missing is counted, and another count's rows are refused", () => {
  const text = (h: Head, rows: Row[]) => Buffer.from(`${JSON.stringify(h)}\n${rows.map(formatRow).join("")}`);
  const a = { path: "a", data: text(head("k", [1, 2]), [row(3), row(0)]) };
  const b = { path: "b", data: text(head("k", [2, 2]), [row(1)]) };
  const j = joinRows([a, b]);
  expect(j.rows.map((r) => r.n)).toEqual([0, 1, 3]);
  expect(j.missing).toBe(1);
  expect(() => joinRows([a, { path: "c", data: text(head("other"), []) }])).toThrow("another count");
  expect(() => joinRows([{ path: "d", data: Buffer.from("no json\n") }])).toThrow("rows file");
});

test("progress says how far, how fast, and how long the rest takes", () => {
  expect(progressLine(150, 300, 50, 25, new Map([["agree", 100], ["wrong", 50]]))).toBe("150 of 300 (50.0%), 2.0 a second, about 2 min left: 100 agree, 50 wrong");
  expect(progressLine(0, 300, 0, 25, new Map())).toContain("no estimate yet");
});

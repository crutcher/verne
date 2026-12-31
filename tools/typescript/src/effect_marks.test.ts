// The table of what rc2's Base claims (tests/effects/README.md, #3920): its form and its counts.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const SETTINGS = [
  "consistent", "effect_free", "nothrow", "terminates_globally", "terminates_locally", "notaskstate",
  "inaccessiblememonly", "noub", "noub_if_noinbounds", "consistent_overlay", "nortcall",
];
// The functions that a program adds a method to.
const ADDED = ["getproperty", "convert", "indexed_iterate", "isequal", "BigFloat", "rem", "Int", "getindex", "rationalize"];
const root = `${import.meta.dir}/../../..`;
const [names = "", ...lines] = readFileSync(`${root}/tests/effects/marks-1.14.0-rc2.tsv`, "utf8").trimEnd().split("\n");
const rows = lines.map((l) => {
  const [file = "", line = "", fn = "", types = "", on = "", claims = "", state = "", fails = "", reach = "", issue = "", ...more] =
    l.split("\t");
  // Each setting shown false, with what a program must add first.
  const failed = fails === "-" ? [] : fails.split(" ").map((f) => {
    const [setting = "", needs = ""] = f.split(":");
    return { setting, needs };
  });
  return { file, line, fn, types, on, claims: claims.split(" "), state, failed, reach, issue, more };
});

test("each row is a place, its claims in order, and a verdict", () => {
  expect(names).toBe("file\tline\tfunction\ttypes\ton\tclaims\tstate\tfails\treach\tissue");
  for (const r of rows) {
    const at = `${r.file}:${r.line}`;
    expect(r.more, at).toEqual([]);
    expect(r.line, at).toMatch(/^\d+(,\d+)?$/);
    expect(["method", "site", "ccall"], at).toContain(r.on);
    expect(r.claims, at).toEqual(SETTINGS.filter((s) => r.claims.includes(s)));
    expect(r.issue, at).toMatch(/^(-|#\d+( #\d+)*)$/);
    expect(["proved", "refuted", "open"], at).toContain(r.state);
    expect(r.failed.length > 0, at).toBe(r.state === "refuted");
    const reach = r.state === "refuted" ? ["public", "internal", "none"] : r.state === "open" ? ["-", "C"] : ["-"];
    expect(reach, at).toContain(r.reach);
    for (const f of r.failed) {
      expect(r.claims, at).toContain(f.setting);
      expect(["alone", ...ADDED], at).toContain(f.needs);
    }
  }
  expect(new Set(rows.map((r) => [r.file, r.line, r.fn, r.types, r.on].join("\t"))).size).toBe(rows.length);
});

test("the counts are the README's", () => {
  const n = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const only = (x: string) => n((r) => r.failed.length > 0 && r.failed.every((f) => f.needs === x));
  expect(["proved", "refuted", "open"].map((s) => n((r) => r.state === s))).toEqual([5, 85, 108]);
  expect(n((r) => r.reach === "C")).toBe(19);
  expect(n((r) => r.failed.some((f) => f.needs === "alone"))).toBe(24);
  expect(ADDED.map(only)).toEqual([49, 5, 1, 1, 1, 1, 1, 1, 1]);
});

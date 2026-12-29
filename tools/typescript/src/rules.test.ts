// Tests of tools/typescript/src/rules.ts (#3071): what is printed is what is checked in, and the table keeps
// the rulebook's own rules.
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, TOPICS } from "../lib/rules_table.ts";
import { ROOT } from "../lib/toolkit.ts";
import { cases } from "./adr_cases.ts";
import { answers, entries, expected, files, leftover, prose, RUN, words } from "./rules.ts";

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const slugs = (es: Entry[]) => es.map((e) => e.slug);

test("the pages and the programs are the table's", () => {
  for (const [path, text] of files()) expect([path, existsSync(join(ROOT, path)) && read(path)]).toEqual([path, text]);
  expect(leftover()).toEqual([]);
});

test("each topic has an entry that Verne answers, and no program is named twice", () => {
  for (const t of TOPICS) expect([t.file, t.entries.some((e) => !e.refused)]).toEqual([t.file, true]);
  expect(new Set(slugs(entries())).size).toBe(entries().length);
});

test("an entry has at most 80 words beside its program", () => {
  expect(entries().filter((e) => words(e) > 80).map((e) => e.slug)).toEqual([]);
});

test("a bug has an issue and a Julia that gives another answer; no other verdict has either", () => {
  const differs = (e: Entry) => e.rc1 !== undefined || e.rc2 !== undefined;
  expect(slugs(entries().filter((e) => (e.verdict === "a bug") !== (e.issue !== undefined)))).toEqual([]);
  expect(slugs(entries().filter((e) => e.verdict === "a bug" && !differs(e)))).toEqual([]);
  expect(slugs(entries().filter((e) => (e.verdict === "open" || e.verdict === "promised") && e.rc1 !== undefined))).toEqual([]);
});

test("a refused program names the issues that would lift it", () => {
  expect(slugs(entries().filter((e) => e.refused?.liftedBy.length === 0))).toEqual([]);
});

test("where Verne is right and rc2 isn't, a case in variants/ and known_differences.txt say so", () => {
  const known = read(`${RUN}/known_differences.txt`).split("\n");
  for (const e of entries().filter((e) => !e.refused)) {
    const line = known.find((l) => l.startsWith(`${RUN}/rule_${e.slug}.jl `));
    if (e.rc2 === undefined) expect([e.slug, e.variant, line]).toEqual([e.slug, undefined, undefined]);
    else {
      expect([e.slug, cases().find((c) => c.n === e.variant)?.issue]).toEqual([e.slug, e.issue]);
      expect(line).toContain(`case ${e.variant}`);
    }
  }
});

test("the expected output, which rc2 wrote, is the table's answer of rc2", () => {
  for (const e of entries().filter((e) => !e.refused)) {
    expect([e.slug, read(`${RUN}/rule_${e.slug}.out`)]).toEqual([e.slug, `ok\n${expected(e, "rc2")}\n`]);
  }
});

const sample: Entry = { slug: "s", rule: "R.", verdict: "a bug", issue: 1, class: "Exact", program: "f()", answer: "1\n2", text: "See ([a b](julia:x.md#L1))." };

test("the comment gives the right answer first, then those of a Julia that differs", () => {
  expect(answers(sample)).toBe("# 1, then 2");
  expect(answers({ ...sample, answer: "1", rc1: "2", rc2: "2" })).toBe("# 1; 1.14.0-rc1 and rc2: 2");
  expect(answers({ ...sample, answer: "1", rc1: "2" })).toBe("# 1; 1.14.0-rc1: 2");
  expect(answers({ ...sample, answer: "1", rc2: "3" })).toBe("# 1; 1.14.0-rc2: 3");
  expect([expected({ ...sample, rc1: "2" }, "rc1"), expected({ ...sample, rc1: "2" }, "rc2")]).toEqual(["2", "1\n2"]);
});

test("a link goes to the pinned source, and counts as its text", () => {
  expect(prose(sample).text).toMatch(/^See \(\[a b\]\(https:\/\/github\.com\/JuliaLang\/julia\/blob\/[0-9a-f]{40}\/x\.md#L1\)\)\.$/);
  expect(words(sample)).toBe(10); // R. / a bug / #1 / Exact / Verne agrees / See a b
});

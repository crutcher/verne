// Tests of tools/typescript/src/closing_words.ts.
import { expect, test } from "bun:test";
import { prMentions, proseMentions, withoutCode } from "./closing_words.ts";

test("a closing keyword in a sentence is prose; on a line of its own, or naming the PR's own item, it is meant", () => {
  const own = new Set([2643]);
  const body = [
    "The round stack, rebased after #2525 closed #2525's work.",
    "This fixes: #12 in passing, and resolved #13.",
    "Closes #2643",
    "Fixes: #14, #15",
    "- Resolves #16 and #17.",
    "It closes #2643, its own item.",
    "closing #18 and fixing #19 are not keywords",
  ].join("\n");
  expect(proseMentions("the body", body, own).map((m) => [m.line, m.words, m.issue])).toEqual([
    [1, "closed #2525", 2525],
    [2, "fixes: #12", 12],
    [2, "resolved #13", 13],
  ]);
});

test("code spans and fenced blocks are skipped, their lines still counted", () => {
  expect(withoutCode("a `closes #1` b\n```\nfixes #2\n```\nc")).toBe("a  b\n\n\n\nc");
  expect(proseMentions("x", "```\nfixed #2\n```\nthen fixed #3", new Set()).map((m) => [m.line, m.issue])).toEqual([[4, 3]]);
});

test("a PR's mentions come from its body and each commit's message; its own items from its title", () => {
  const pr = {
    title: "eval: round (#2643, layer 2)",
    body: "Closes #2643\n\nThe old path closed #2525.",
    commits: { nodes: [{ commit: { message: "eval: round\n\nThis fixes #2643 and fixes #9." } }] },
  };
  expect(prMentions(pr).map((m) => `${m.where}:${m.line}:${m.issue}`)).toEqual(["the body:3:2525", "commit 1's message:3:9"]);
  expect(prMentions({ title: "t", body: null })).toEqual([]);
});

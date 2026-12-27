// Tests of src/state.ts (#2818): which comment is the newest state comment, the marker on a posted one,
// what is printed, and the gh calls made, with a stand-in `gh`.
import { expect, test } from "bun:test";
import type { Runner } from "../lib/merge_queue.ts";
import { main, MARKER, newestState, render, withMarker, type StateComment } from "./state.ts";

const issue = { number: 7, title: "a title", state: "OPEN", url: "u/7", body: "the body\n" };
const c = (at: string, body: string): StateComment => ({ url: `u/7#${at}`, at, by: "someone", body });

/** A fake `gh`: answers `issue view` and `api` (comments, already filtered, one JSON per line); records calls and input. */
function fakeGh(states: StateComment[], fail = false): Runner & { calls: string[]; inputs: (string | undefined)[] } {
  const calls: string[] = [];
  const inputs: (string | undefined)[] = [];
  const run: Runner = (cmd, _cwd, input) => {
    calls.push(cmd.join(" "));
    inputs.push(input);
    if (fail) return { status: 1, stdout: "", stderr: "HTTP 403: API rate limit exceeded" };
    if (cmd[1] === "issue" && cmd[2] === "view") return { status: 0, stdout: JSON.stringify(issue), stderr: "" };
    if (cmd[1] === "api") return { status: 0, stdout: states.map(s => JSON.stringify(s)).join("\n") + "\n", stderr: "" };
    if (cmd[1] === "issue" && cmd[2] === "comment") return { status: 0, stdout: "u/7#new\n", stderr: "" };
    return { status: 1, stdout: "", stderr: "not faked" };
  };
  return Object.assign(run, { calls, inputs });
}

function capture(argv: string[], run: Runner, files: Record<string, string> = {}) {
  let out = "", err = "";
  const status = main(argv, run, f => files[f] ?? "", s => { out += s; }, s => { err += s; });
  return { status, out, err };
}

test("the newest state comment wins, by time; other comments are never state", () => {
  const old = c("2026-12-25T00:00:00Z", `${MARKER}\nold`);
  const mid = c("2026-12-26T00:00:00Z", "a plain comment that quotes <!-- verne-state --> later");
  const nu = c("2026-12-27T00:00:00Z", `  ${MARKER}\nnew`);
  expect(newestState([old, mid, nu])).toBe(nu);
  expect(newestState([nu, old])).toBe(nu);
  expect(newestState([mid])).toBeNull();
  expect(newestState([])).toBeNull();
});

test("a posted comment gets the marker once, first", () => {
  expect(withMarker("open layers: none\n")).toBe(`${MARKER}\nopen layers: none\n`);
  expect(withMarker(`\n${MARKER}\nx\n\n`)).toBe(`${MARKER}\nx\n`);
});

test("reading prints the issue, then the newest state comment", () => {
  const run = fakeGh([c("2026-12-25T00:00:00Z", `${MARKER}\nold`), c("2026-12-26T00:00:00Z", `${MARKER}\nnext: layer 4`)]);
  const r = capture(["7"], run);
  expect(r.status).toBe(0);
  expect(r.out).toContain("#7 a title [OPEN]");
  expect(r.out).toContain("the body");
  expect(r.out).toContain("next: layer 4");
  expect(r.out).not.toContain("old");
  expect(run.calls.some(c => c.includes("--paginate") && c.includes("repos/crutcher/verne/issues/7/comments"))).toBe(true);
});

test("--state-only skips the issue; no state comment says how to read the thread", () => {
  const run = fakeGh([]);
  const r = capture(["7", "--state-only"], run);
  expect(r.status).toBe(0);
  expect(r.out).not.toContain("a title");
  expect(r.out).toContain("gh issue view 7 --comments");
  expect(run.calls.some(c => c.includes("issue view"))).toBe(false);
});

test("--post sends the file with the marker through gh issue comment", () => {
  const run = fakeGh([]);
  const r = capture(["7", "--post", "s.md"], run, { "s.md": "next: layer 4\n" });
  expect(r.status).toBe(0);
  expect(run.calls).toEqual(["gh issue comment 7 -R crutcher/verne --body-file -"]);
  expect(run.inputs[0]).toBe(`${MARKER}\nnext: layer 4\n`);
  expect(r.err).toBe("");
});

test("--post warns on a long comment and refuses an empty one", () => {
  const long = capture(["7", "--post", "s.md"], fakeGh([]), { "s.md": Array.from({ length: 40 }, (_, i) => `line ${i}`).join("\n") });
  expect(long.status).toBe(0);
  expect(long.err).toContain("warning: 41 lines");
  const run = fakeGh([]);
  const empty = capture(["7", "--post", "s.md"], run, { "s.md": `${MARKER}\n\n` });
  expect(empty.status).toBe(1);
  expect(run.calls).toEqual([]);
});

test("bad arguments and gh failures exit non-zero with a reason", () => {
  expect(capture([], fakeGh([])).status).toBe(2);
  expect(capture(["x"], fakeGh([])).status).toBe(2);
  expect(capture(["7", "--bogus"], fakeGh([])).status).toBe(2);
  expect(capture(["7", "--post"], fakeGh([])).status).toBe(2);
  const r = capture(["7"], fakeGh([], true));
  expect(r.status).toBe(1);
  expect(r.err).toContain("rate limit");
});

test("render names the newest comment's link", () => {
  expect(render(null, c("t", `${MARKER}\nx`), 7)).toContain("u/7#t");
});

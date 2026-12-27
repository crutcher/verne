// Tests of tools/typescript/src/token_spend.ts (#2818), over a transcript made for the test.
import { expect, test } from "bun:test";
import { classify, cost, family, readAgent, report } from "./token_spend.ts";

const call = (rid: string, usage: object, tools: { id: string; name: string; input: object }[]) =>
  JSON.stringify({ type: "assistant", requestId: rid, timestamp: "2026-12-26T00:00:00Z", message: { usage, content: tools.map((t) => ({ type: "tool_use", ...t })) } });
const result = (id: string, text: string) => JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, content: text }] } });

const LINES = [
  call("r1", { input_tokens: 10, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100, output_tokens: 20 }, [
    { id: "t1", name: "Bash", input: { command: "cd /x && grep -n foo a.rt" } },
    { id: "t2", name: "Bash", input: { command: "bun tools/typescript/src/where.ts foo" } },
  ]),
  result("t1", "x".repeat(220)),
  result("t2", "y".repeat(22)),
  call("r2", { input_tokens: 0, cache_read_input_tokens: 2000, cache_creation_input_tokens: 0, output_tokens: 10 }, [{ id: "t3", name: "Edit", input: {} }]),
  result("t3", "ok"),
  JSON.stringify({ type: "system", subtype: "compact_boundary" }),
  call("r3", { input_tokens: 0, cache_read_input_tokens: 500, cache_creation_input_tokens: 0, output_tokens: 1 }, []),
  "not json",
];

test("families: what a command mostly does", () => {
  expect(family("Bash", { command: "cd /a && sed -n 1,9p f" })).toBe("read slice (sed/cat/head)");
  expect(family("Bash", { command: "bazel build //crates/x 2>&1 | tail -3" })).toBe("bazel build/test");
  expect(family("Bash", { command: "bun tools/typescript/src/where.ts f" })).toBe("where.ts");
  expect(family("mcp__rustrover__search_text", {})).toBe("mcp:rustrover");
  expect(classify("pool-3: #2818 layer 1")).toBe("feature");
  expect(classify("Merge lane 2")).toBe("merge");
  expect(classify("RFC 08: ADR")).toBe("meta");
});

test("an agent's calls, results carried to the end of their segment, and first write", () => {
  const a = readAgent("a1", "#2818 tooling", LINES);
  expect(a.calls.map((c) => [c.seg, c.tools])).toEqual([[0, 2], [0, 1], [1, 0]]);
  expect(a.firstWrite).toBe(1);
  // t1 and t2 come after call 0 and are read again by call 1; t3 by no call before the compaction.
  expect(a.results.map((r) => [r.family, r.chars, r.carry])).toEqual([
    ["search (grep/find/ls)", 220, 1],
    ["where.ts", 22, 1],
    ["Edit", 2, 0],
  ]);
  expect(cost(a.calls[0]!)).toBe(10 + 100 + 200 + 100);
  const out = report([a]).join("\n");
  expect(out).toContain("## 1 agents, 3 API calls");
  expect(out).toContain("| feature | 1 | 3 |");
  expect(out).toContain("parallel: 50.0% of API calls with a tool call make more than one");
  expect(out).toContain("where.ts lookups 1");
  expect(out).toContain("against 1 searches by grep, find or ls");
  expect(out).toContain("compactions: 1 in 1 agents");
});

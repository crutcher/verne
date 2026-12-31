import { expect, test } from "bun:test";
import { report, reservations } from "./proof_memory.ts";

async function* chunks(...parts: string[]) {
  yield* parts;
}

function action(path: string, mib: number, fields = {}) {
  return JSON.stringify({
    mnemonic: "RattleTheorem", commandArgs: ["rattle", "theorem", "--output", path, "--threads", "4"],
    metrics: { measuredMemoryPeakBytes: String(mib * 1024 ** 2) }, ...fields,
  });
}

test("the two test theorems have separate peaks and a fifth is within the margin", async () => {
  const path = "eval.tests.theorem", linked = "eval.tests.linked-theorem";
  const query = [path, linked].map(p => `action 'Checking the theorem of //crates/verne/eval:eval.tests'
  Outputs: [${p}, ${p}.cache (TreeArtifact)]
  ExecutionInfo: {cpu:1: '', resources:memory:6000: ''}
`).join("");
  const first = action(path, 5000, { input: "a}b" });
  const log = chunks(first.slice(0, 12), first.slice(12) + action(linked, 7500.25));
  expect((await report(log, reservations(query))).slice(1)).toEqual([
    "7501\t6000\t4\teval.tests.linked-theorem\treview",
    "5000\t6000\t4\teval.tests.theorem",
    "# 2 measured, 0 cached, 0 failed or unmeasured",
  ]);
});

test("a cached or failed proof gives no estimate for the next build", async () => {
  const log = chunks(action("a", 500, { cacheHit: true }), action("b", 500, { exitCode: 1 }),
    action("c", 0), action("d", 500, { mnemonic: "RattleContracts" }));
  expect((await report(log)).slice(1)).toEqual(["# 0 measured, 1 cached, 2 failed or unmeasured"]);
  expect(await report(chunks(action("x", 1)))).toContain("1\t-\t4\tx");
});

test("a truncated action fails the report", async () => {
  await expect(report(chunks("{"))).rejects.toThrow("incomplete Bazel action");
});

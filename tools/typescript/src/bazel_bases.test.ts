// Tests of bazel_bases.ts (#3245): what is done with each output base, and the report.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Base, decide, readBases, report } from "./bazel_bases.ts";

const DAY = 86_400_000;
const now = 100 * DAY;
const base = (b: Partial<Base>): Base => ({ dir: "/b/x", workspace: "/w/x", live: true, lastUsed: now, serverUp: false, worked: false, kb: null, ...b });

test("an orphan is removed, an idle live base cleaned, and a base in use never touched", () => {
  const keep = new Set<string>();
  expect(decide(base({ live: false }), now, 3, keep)).toBe("orphan");
  expect(decide(base({ lastUsed: now - 4 * DAY }), now, 3, keep)).toBe("idle");
  expect(decide(base({ lastUsed: now - 2 * DAY }), now, 3, keep)).toBe("kept");
  // Its server runs: busy, even with its workspace gone.
  expect(decide(base({ live: false, serverUp: true }), now, 3, keep)).toBe("busy");
  // A process works in it (an agent's session): busy however old its last build.
  expect(decide(base({ lastUsed: now - 30 * DAY, worked: true }), now, 3, keep)).toBe("busy");
  // Named by --keep: kept, orphan or not.
  expect(decide(base({ live: false }), now, 3, new Set(["/w/x"]))).toBe("kept");
  // No DO_NOT_BUILD_HERE: whose it is isn't known, so it is left alone.
  expect(decide(base({ workspace: null, live: false }), now, 3, keep)).toBe("unknown");
  // A base with no command recorded is idle.
  expect(decide(base({ lastUsed: 0 }), now, 3, keep)).toBe("idle");
});

test("the report lists orphans first, then by size, and totals what each verdict holds", () => {
  const rows = [
    { base: base({ dir: "/b/k", kb: 3 * 1048576 }), verdict: "kept" as const },
    { base: base({ dir: "/b/o1", live: false, kb: 1048576 }), verdict: "orphan" as const },
    { base: base({ dir: "/b/o2", live: false, kb: 2 * 1048576 }), verdict: "orphan" as const },
  ];
  const { lines, freed } = report(rows, now);
  expect(lines.map((l) => l.split(/\s+/)[0])).toEqual(["orphan", "orphan", "kept"]);
  expect(lines[0]).toContain("o2");
  expect(freed.get("orphan")).toBe(3 * 1048576);
  expect(freed.get("kept")).toBe(3 * 1048576);
});

test("bases are read by their DO_NOT_BUILD_HERE, Bazel's own directories left out", () => {
  const root = mkdtempSync(join(tmpdir(), "bazel-bases-"));
  try {
    const live = mkdtempSync(join(tmpdir(), "bazel-ws-"));
    for (const [name, ws] of [["aa", live], ["bb", "/nonexistent/worktree"]] as const) {
      mkdirSync(join(root, name));
      writeFileSync(join(root, name, "DO_NOT_BUILD_HERE"), ws);
    }
    mkdirSync(join(root, "install"));
    mkdirSync(join(root, "cc"));
    const bs = readBases(root, true);
    expect(bs.map((b) => [b.dir.split("/").pop(), b.live, b.workspace === null])).toEqual([["aa", true, false], ["bb", false, false], ["cc", false, true]]);
    expect(bs.every((b) => b.kb !== null && !b.serverUp)).toBe(true);
    rmSync(live, { recursive: true });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

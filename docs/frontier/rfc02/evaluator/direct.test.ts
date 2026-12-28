// Direct comparison of the two records kept by yardstick.py rc1.
// Run with bun test ./direct.test.ts.
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { read } from "./answer";
import { compareDirect, collection } from "./direct";

const root = mkdtempSync(join(tmpdir(), "direct-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const file = join(root, "P01.json");
const image = { verdict: "right", moves: 2428, reason: "" } as const;
// The old P01 report and its two direct runs. Only the wrapper missed bye.
const before = read("(1, 3997572, some (returned (struct (named 11 empty) empty)), 104 ∷ 105 ∷ 10 ∷ [], [])");
const direct = { status: 0, out: [...Buffer.from("hi\nbye\n")], err: "" };
writeFileSync(file, JSON.stringify([direct, direct]));
test("an image match without direct evidence is not compared", () => {
  expect(compareDirect(image, before).verdict).toBe("not compared");
  expect(collection(join(root, "project/src"))).toContain(root);
  expect(collection(join(root, "images"))).toContain(root);
});
test("a wrapper and image can both lose a hook", () => {
  expect(compareDirect(image, before, file).verdict).toBe("differs");
  expect(compareDirect(image, before, file).reason).toContain("stdout at byte 3");
});

test("an uncaught error leaves the hook output in the comparison", () => {
  const reported = read("(1, 986698, some (uncaught (struct (named 53 empty) (more (ref (named 28 empty) (start 68)) empty))), 99 ∷ 97 ∷ 117 ∷ 103 ∷ 104 ∷ 116 ∷ 32 ∷ 49 ∷ 10 ∷ [], [])");
  const h2 = join(root, "H2.json");
  const run = { status: 1, out: [...Buffer.from("caught 1\n")],
    err: "ERROR: LoadError: failed\nStacktrace:\n [1] error(s::String)\n   @ Base error.jl:56\n [2] top-level scope\n   @ H2.in:2:1\nin expression starting at H2.in:2\n" };
  writeFileSync(h2, JSON.stringify([run, run]));
  expect(compareDirect({ ...image, moves: 13302 }, reported, h2).verdict).toBe("right");
});

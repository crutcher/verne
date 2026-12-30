// Tests of tools/typescript/src/proof_steps.ts (#2304, #2385): reports read out of a record pack's bytes,
// goals sorted into functions and kinds, and the report across crates.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { answers, crossSummary, findStates, functionOf, kindOf, objectEnd, pattern, readCrates, reports, summary, target, wasted } from "./proof_steps.ts";

// A report as AnTT writes one, between the binary parts of a pack.
const report = (name: string, e: number, calls: unknown[][]) =>
  JSON.stringify({ aux: [["x", "a } brace in a string", "and a \" quote"]], calls, name, phases: [1], steps: [e, 7, 0] });

const pack = (...items: string[]) => "ATR4\u0000\u0001junk" + items.map((it) => `\u0005${it}\u0002`).join("{\"derived\":[]}");

test("finds the end of an object past braces and quotes in strings", () => {
  const text = 'xx{"a":"}","b":[{"c":"\\""}]}yy';
  expect(text.slice(2, objectEnd(text, 2))).toBe('{"a":"}","b":[{"c":"\\""}]}');
  expect(objectEnd('{"a":', 0)).toBe(-1);
});

test("reads each report's steps and calls, and skips other JSON", () => {
  const text = pack(
    report("parser-f-returns", 5_000_000, [["grind_qf", [1], 4_380_000, false], ["grind", [1], 600_000, true]]),
    report("parser-f-returns-clause-fits", 1000, []),
  );
  const found = reports(text, "p");
  expect(found.map((r) => r.name)).toEqual(["parser-f-returns", "parser-f-returns-clause-fits"]);
  expect(found[0]?.e).toBe(5_000_000);
  expect(found[0]?.k).toBe(7);
  expect(found[0]?.calls).toEqual([
    { tactic: "grind_qf", steps: 4_380_000, proved: false },
    { tactic: "grind", steps: 600_000, proved: true },
  ]);
  expect(found[1]?.calls).toEqual([]);
});

test("a goal's function is the longest that names it; its kind follows", () => {
  const fns = ["parser-parse_range_colons", "parser-parse_range"];
  expect(functionOf("parser-parse_range_colons-returns", fns)).toBe("parser-parse_range_colons");
  expect(functionOf("parser-parse_range-returns-then-d-eq0", fns)).toBe("parser-parse_range");
  expect(functionOf("other-g-returns", fns)).toBe("other-g");
  expect(kindOf("parser-parse_range-returns", "parser-parse_range")).toBe("returns");
  expect(kindOf("parser-parse_range-returns-then-d-eq0", "parser-parse_range")).toBe("returns");
  expect(kindOf("parser-parse_range-returns-clause-keeps", "parser-parse_range")).toBe("returns-clause-keeps");
  expect(kindOf("parser-parse_range-emit-requires-clause-closes", "parser-parse_range")).toBe("requires");
  expect(kindOf("parser-parse_range_colons-again-preserved", "parser-parse_range_colons")).toBe("loop or step: preserved");
});

test("reads only the answers' packs of a state, and counts goals recorded twice", () => {
  const state = mkdtempSync(join(tmpdir(), "proof_steps-"));
  try {
    const dir = join(state, "theorem.cache", "records");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "Rattle-c-crate-answers.piece'0.decls.oantt"), pack(report("m-f-returns", 10, [])));
    writeFileSync(join(dir, "Rattle-c-crate-answers.decls.oantt"), pack(report("m-f-returns", 12, []), report("m-g-returns", 3, [])));
    writeFileSync(join(dir, "Rattle-c-crate-needs.decls.oantt"), pack(report("m-f-at-returns", 99, [])));
    const { all, repeated } = answers(state);
    expect(all.map((r) => r.name).sort()).toEqual(["m-f-returns", "m-f-returns", "m-g-returns"]);
    expect(repeated).toBe(1);
  } finally {
    rmSync(state, { recursive: true });
  }
  expect(() => answers(join(tmpdir(), "proof_steps-none"))).toThrow("run the crate's .dev first");
});

test("the summary adds up steps by kind and by call", () => {
  const all = reports(
    pack(
      report("m-f-returns", 2_000_000, [["grind_qf", [1], 1_500_000, false], ["grind", [1], 500_000, true]]),
      report("m-f-returns-clause-fits", 1_000_000, [["grind_qf", [1], 1_000_000, true]]),
    ),
  );
  const text = summary(all, ["m-f"], 5, true).join("\n");
  expect(text).toContain("2 answers, 3.0 M steps");
  expect(text).toContain("| returns | 1 | 2.0 M |");
  expect(text).toContain("| `grind_qf`, failed | 1 | 1.5 M |");
  expect(text).toContain("| m-f | 2 | 3.0 M |");
  expect(text).toContain("| `m-f-returns` | 2.0 M | grind_qf ✗ 1.5 M, grind ✓ 0.5 M |");
});

test("a record's waste is its failed calls' steps; its pattern lists them first", () => {
  const [r] = reports(pack(report("m-f-returns", 5, [["grind", [1], 600, true], ["grind_qf", [1], 4_000_000, false]])));
  expect(r && wasted(r)).toBe(4_000_000);
  expect(r && pattern(r)).toBe("grind_qf ✗, grind ✓");
  const [none] = reports(pack(report("m-g-returns", 5, [])));
  expect(none && pattern(none)).toBe("(no call)");
});

test("--proofs adds the packs of proofs/ and the invariants, never the generated needs", () => {
  const state = mkdtempSync(join(tmpdir(), "proof_steps-"));
  try {
    const dir = join(state, "theorem.cache", "records");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "Rattle-c-crate-answers.decls.oantt"), pack(report("m-f-returns", 1, [])));
    writeFileSync(join(dir, "Rattle-c-crate-proofs.Loops.decls.oantt"), pack(report("loop-lemma", 2, [])));
    writeFileSync(join(dir, "Rattle-c-crate-invariants.decls.oantt"), pack(report("m-f", 3, [])));
    writeFileSync(join(dir, "Rattle-c-crate-needs.decls.oantt"), pack(report("m-f-returns-goal", 4, [])));
    expect(answers(state).all.map((r) => r.name)).toEqual(["m-f-returns"]);
    expect(answers(state, true).all.map((r) => r.name).sort()).toEqual(["loop-lemma", "m-f", "m-f-returns"]);
  } finally {
    rmSync(state, { recursive: true });
  }
});

test("finds the .dev states of a tree laid out like bazel-bin, and ranks crates by waste", () => {
  const root = mkdtempSync(join(tmpdir(), "proof_steps-"));
  try {
    const put = (pkg: string, state: string, ...items: string[]) => {
      const dir = join(root, pkg, state, "theorem.cache", "records");
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "Rattle-x-crate-answers.decls.oantt"), pack(...items));
    };
    put("crates/g/a", "a.dev.state", report("m-f-returns", 5_000_000, [["grind_qf", [1], 4_000_000, false], ["grind", [1], 900_000, true]]));
    put("crates/g/b", "b.dev.state", report("m-g-returns", 9_000_000, [["grind_qf", [1], 9_000_000, true]]));
    put("crates/g/b", "b.tests.dev.state", report("t-returns", 1, []));
    put("tests/drivers/d", "d_driver.dev.state", report("h-returns", 1, []));
    mkdirSync(join(root, "crates/g/a/a.dev.runfiles/crates/g/z/z.dev.state"), { recursive: true });
    const states = findStates(root);
    expect(states.map((s) => `${s.pkg}:${s.crate}`)).toEqual(["crates/g/a:a", "crates/g/b:b", "tests/drivers/d:d_driver"]);
    expect(findStates(root, true).map((s) => s.crate)).toContain("b.tests");
    // Date.now() has whole milliseconds. The newest record may have a fraction more (#3290).
    const at = statSync(join(root, "crates/g/a/a.dev.state/theorem.cache/records/Rattle-x-crate-answers.decls.oantt")).mtimeMs;
    const crates = readCrates(states, false, at - 0.25);
    expect(crates[0]?.ageHours).toBe(0);
    expect(readCrates(states, false, at + 3.6e6)[0]?.ageHours).toBe(1);
    const text = crossSummary(crates, 5, () => ["m-f", "m-g"]).join("\n");
    expect(text).toContain("3 crates, 3 records, 14.0 M steps, 4.0 M of them (29%) in failed tactic calls");
    // a is first by waste, second by steps; one call ran out of its budget
    expect(text).toMatch(/\| a \| 1 \| 5\.0 M \(2\) \| 4\.0 M \| 80% \| 1 \| 0 h \|\n\| b \|/);
    expect(text).toContain("| grind_qf ✗, grind ✓ | returns | 1 | 5.0 M | 4.0 M | a 4.0 M |");
    expect(text).toContain("| a | m-f | 1 | 5.0 M | 4.0 M |");
    expect(text).toContain("| b | `m-g-returns` | 9.0 M | 0.0 M | grind_qf ✓ 9.0 M |");
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("a label names a package and target; a crate's name, its own", () => {
  expect(target("//tests/drivers/nat:nat_driver")).toEqual({ pkg: "tests/drivers/nat", crate: "nat_driver" });
  expect(target("nat")).toEqual({ pkg: "crates/math/nat", crate: "nat" });
});

// Tests of proved_once.ts (#3266): each crate's tests are proved once, and no proof of the call is lost.
import { expect, test } from "bun:test";
import { hasTest, once, parse, proveOnce, rewrite, type Rule } from "./proved_once.ts";

const rule = (name: string, kind: string, more: Partial<Rule> = {}): Rule =>
  ({ name, kind, deps: [], harnesses: [], crate: "", withTests: "", srcs: [], proved: true, manual: false, ...more });
type Crate = { deps?: string[]; tested?: boolean; tests?: boolean; proved?: boolean };
/** A crate as `rattle_library` declares it, with tests in its source or not, and `rattle_test`'s rules if `tested`. */
const crate = (n: string, { deps = [], tested = true, tests = tested, proved = true }: Crate = {}): Rule[] => [
  rule(`//${n}`, "_library", { deps, withTests: `//${n}.tests`, srcs: tests ? ["tested.rt"] : ["plain.rt"] }),
  rule(`//${n}.tests`, "_library", { deps, manual: true, srcs: tests ? ["tested.rt"] : ["plain.rt"] }),
  ...(tested ? [
    rule(`//${n}_test`, "_crate_test", { harnesses: [`//${n}_h`, `//${n}_io`], crate: `//${n}.tests`, proved: false }),
    rule(`//${n}_h`, "_binary", { deps: [`//${n}.tests`], withTests: `//${n}_h.tests`, srcs: ["tested.rt"], proved }),
    rule(`//${n}_io`, "_binary", { deps: [`//${n}.tests`], withTests: `//${n}_io.tests`, srcs: ["tested.rt"], proved }),
  ] : []),
];
const has = (srcs: string[]) => srcs.includes("tested.rt");
const of = (n: string) => [`//${n}`, `//${n}.tests`, `//${n}_test`, `//${n}_h`, `//${n}_io`];

test("a crate with its test in the call: the test proves it, and the library isn't named", () => {
  expect(once(crate("a"), of("a"), has)).toEqual({ add: [], drop: ["//a"] });
});

test("a crate below, whose tests a named library proved: its own test is named instead", () => {
  const rules = [...crate("a"), ...crate("b", { deps: ["//a"] })];
  expect(once(rules, of("b"), has)).toEqual({ add: ["//a_test"], drop: ["//b"] });
  expect(once(rules, ["//b"], has)).toEqual({ add: ["//a_test", "//b_test"], drop: ["//b"] });
});

test("a crate without tests needs only a program that links it", () => {
  const rules = [...crate("a", { tested: false }), ...crate("b", { deps: ["//a"] })];
  expect(once(rules, [...of("a"), ...of("b")], has)).toEqual({ add: [], drop: ["//a", "//b"] });
});

test("a library stays if no proved program holds it: unlinked, tests that nothing runs, or an unproved test", () => {
  expect(once(crate("a", { tested: false }), ["//a"], has)).toEqual({ add: [], drop: [] });
  const rules = [...crate("a", { tested: false, tests: true }), ...crate("b", { deps: ["//a"] })];
  expect(once(rules, of("b"), has)).toEqual({ add: ["//a"], drop: ["//b"] });
  expect(once(crate("a", { proved: false }), of("a"), has)).toEqual({ add: [], drop: [] });
});

test("a program with tests that nothing runs keeps its validations: the call stays as it was", () => {
  const program = (srcs: string[]) => [...crate("a"), rule("//p", "_binary", { deps: ["//a"], withTests: "//p.tests", srcs }),
    rule("//p.tests", "_library", { deps: ["//a"], manual: true, srcs })];
  expect(once(program(["tested.rt"]), [...of("a"), "//p"], has)).toBeNull();
  expect(once(program(["plain.rt"]), [...of("a"), "//p"], has)).toEqual({ add: [], drop: ["//a"] });
});

test("the call names what it adds and leaves out after its patterns, or stays as it is", () => {
  expect(rewrite(["bazel", "test", "--keep_going", "//a/...", "//b"], { add: ["//c:c_test"], drop: ["//a:a"] }))
    .toEqual(["bazel", "test", "--keep_going", "--norun_validations", "--", "//a/...", "//b", "//c:c_test", "-//a:a"]);
  expect(rewrite(["bazel", "test", "//a/..."], { add: [], drop: [] })).toEqual(["bazel", "test", "//a/..."]);
  expect(rewrite(["bazel", "test", "//a/..."], null)).toEqual(["bazel", "test", "//a/..."]);
});

const line = (r: Rule) => JSON.stringify({ type: "RULE", rule: { name: r.name, ruleClass: r.kind, attribute: [
  { name: "deps", stringListValue: r.deps }, { name: "with_tests", stringValue: r.withTests }, { name: "crate", stringValue: r.crate },
  { name: "harness", stringValue: r.harnesses[0] ?? "" }, { name: "io_harness", stringValue: r.harnesses[1] ?? "" },
  { name: "srcs", stringListValue: r.srcs }, { name: "proved", stringValue: String(r.proved), booleanValue: r.proved },
  { name: "tags", stringListValue: r.manual ? ["manual"] : [] }] } });

test("Bazel's answer is read, and without one the call stays as it was", () => {
  const rules = crate("a"), argv = ["bazel", "test", "//a/..."], text = rules.map(line).join("\n");
  expect(parse(text)).toEqual(rules);
  const query = (_e: string, output: string) => output === "label" ? of("a").join("\n") : text;
  expect(proveOnce(argv, query, has)).toEqual(["bazel", "test", "--norun_validations", "--", "//a/...", "-//a"]);
  expect(proveOnce(argv, () => null, has)).toEqual(argv);
  expect(proveOnce(argv, (_e, output) => output === "label" ? "" : null, has)).toEqual(argv);
  expect(proveOnce(["bazel", "build", "//a"], query, has)).toEqual(["bazel", "build", "//a"]);
});

test("a source has a test by its text, and one that can't be read counts as if it had", () => {
  for (const text of ["#[test]\nfn f() {}", "#[cfg(test)]\nmod tests;", "#[cfg(all(test, unix))]", null]) expect(hasTest(text)).toBe(true);
  for (const text of ["fn test() {}", "// a test", "#[cfg(feature = \"latest\")]"]) expect(hasTest(text)).toBe(false);
});

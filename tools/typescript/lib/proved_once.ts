/**
 * Has a `bazel test` prove each crate's tests once instead of twice (#3266), and lose no proof by it.
 *
 * Rattle's rules prove a crate with tests up to three times: `NAME`, and `NAME.tests` (the whole crate again, with
 * its tests) twice: for the program that runs the tests, with the contracts' records, and alone. The two hold the
 * same obligations: the program's takes the crate's contracts from a step of their own, and its verdict checks the
 * types. Only a named library, or a program's validations, asks for the one alone, and it asks for that of every
 * crate below it too. So this names no library, turns the validations off, and names the tests instead.
 *
 * Every crate that the call proved before is still proved: by a program that links it with its tests, or, if it has
 * no `#[test]`, by one that links it. Where no proved program does, the library itself stays in the call.
 * The crates of `@rattle` aren't followed: a layer doesn't change them, and a full presubmit proves them.
 */

/** A rule of rules.bzl, as `bazel query --output=streamed_jsonproto` gives it. */
export type Rule = {
  name: string; kind: string; deps: string[]; harnesses: string[]; crate: string; withTests: string; srcs: string[];
  proved: boolean; manual: boolean;
};

type Attribute = { name: string; stringValue?: string; stringListValue?: string[]; booleanValue?: boolean };

/** The rules in the query's output, a JSON object a line. */
export function parse(text: string): Rule[] {
  return text.split("\n").filter(Boolean).flatMap((line) => {
    const rule = (JSON.parse(line) as { rule?: { name: string; ruleClass: string; attribute?: Attribute[] } }).rule;
    if (!rule) return [];
    const at = new Map((rule.attribute ?? []).map((a) => [a.name, a]));
    const one = (n: string) => at.get(n)?.stringValue ?? "";
    const list = (n: string) => at.get(n)?.stringListValue ?? [];
    const proved = at.get("proved");
    return [{
      name: rule.name, kind: rule.ruleClass, deps: list("deps"), harnesses: [one("harness"), one("io_harness")].filter(Boolean),
      crate: one("crate"), withTests: one("with_tests"), srcs: list("srcs"),
      proved: proved?.booleanValue ?? proved?.stringValue === "true", manual: list("tags").includes("manual"),
    }];
  });
}

/**
 * What to name in place of `named` (what the call's patterns match), as targets to add and libraries to leave out;
 * null if that would lose a proof. `rules` has everything below `named` and below every `rattle_test` of the
 * repository; `hasTests` says whether one of a crate's sources has a test.
 */
export function once(rules: Rule[], named: string[], hasTests: (srcs: string[]) => boolean): { add: string[]; drop: string[] } | null {
  const by = new Map(rules.map((r) => [r.name, r]));
  const get = (n: string) => by.get(n);
  const closure = (from: string[], next: (r: Rule) => string[]) => {
    const seen = new Set<string>(), queue = [...from];
    for (let n = queue.pop(); n !== undefined; n = queue.pop()) {
      if (seen.has(n)) continue;
      seen.add(n);
      const r = get(n);
      if (r) queue.push(...next(r));
    }
    return seen;
  };
  const programs = (r: Rule) => (r.kind === "_binary" ? [r.name] : r.harnesses).filter((p) => get(p)?.proved);
  const built = named.map(get).filter((r) => r !== undefined).filter((r) => !r.manual);

  // What the call proved so far, and what its programs link: only `deps` reach a verdict.
  const before = closure(built.map((r) => r.name), (r) => [...r.deps, ...r.harnesses, ...(r.withTests ? [r.withTests] : [])]);
  const links = (rs: Rule[]) => closure(rs.flatMap(programs), (r) => r.deps);
  // A test's own programs are Rattle's sources, and have no test.
  const harnesses = new Set(rules.flatMap((r) => r.harnesses));
  const crates = [...before].filter((n) => n.startsWith("//") && !harnesses.has(n)).map(get).filter((r) => r !== undefined)
    .filter((r) => r.proved && r.withTests && (r.kind === "_library" || built.includes(r)));
  const held = (r: Rule, linked: Set<string>) => linked.has(r.withTests) || (linked.has(r.name) && !hasTests(r.srcs));

  const linked = links(built);
  const tests = crates.filter((r) => !held(r, linked))
    .flatMap((r) => rules.filter((t) => t.kind === "_crate_test" && !t.manual && t.crate === r.withTests));
  const after = links([...built, ...tests]);
  const left = crates.filter((r) => !held(r, after));
  if (left.some((r) => r.kind !== "_library")) return null;
  const stay = new Set(left.map((r) => r.name));
  return {
    add: [...new Set([...tests.map((t) => t.name), ...stay])].filter((n) => !built.some((r) => r.name === n)).sort(),
    drop: built.filter((r) => r.kind === "_library" && r.proved && !stay.has(r.name)).map((r) => r.name).sort(),
  };
}

/** `argv`, a `bazel test` of patterns, with what `once` found. */
export function rewrite(argv: string[], change: { add: string[]; drop: string[] } | null): string[] {
  if (!change?.drop.length) return argv;
  const at = argv.findIndex((a) => a.startsWith("//"));
  return [...argv.slice(0, at), "--norun_validations", "--", ...argv.slice(at), ...change.add, ...change.drop.map((r) => `-${r}`)];
}

/** The same, asking Bazel for the rules. If it doesn't answer, `argv` as it is. */
export function proveOnce(argv: string[], query: (expression: string, output: string) => string | null, hasTests: (srcs: string[]) => boolean): string[] {
  const patterns = argv.filter((a) => a.startsWith("//"));
  if (argv[1] !== "test" || !patterns.length) return argv;
  const kinds = (of: string) => `kind("^_(library|binary|crate_test) rule", ${of})`, set = `set(${patterns.join(" ")})`;
  const named = query(kinds(set), "label");
  const rules = named === null ? null : query(kinds(`deps(${set} + kind("^_crate_test rule", //...))`), "streamed_jsonproto");
  if (named === null || rules === null) return argv;
  return rewrite(argv, once(parse(rules), named.split("\n").filter(Boolean), hasTests));
}

/** Whether a source has a test, by its text; one that can't be read counts as if it had. */
export function hasTest(text: string | null): boolean {
  return text === null || /#\[test\]|\bcfg\([^\]]*\btest\b/.test(text);
}

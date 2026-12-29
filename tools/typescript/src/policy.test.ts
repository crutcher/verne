// Tests of policy.ts (#3448): the family's checks, the ε-greedy pick by role, the brief lines, and the
// `policy:` line a PR body records.
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { briefLines, draws, type Gh, main, parsePolicies, pick, POLICIES, recorded, withPolicy } from "./policy.ts";

const small = {
  epsilon: 0.5, roles: ["feature", "merge"],
  choices: { checks: { one: "Run layer_check.", many: "Run each check." }, "//": "a comment" },
  policies: [
    { id: "a", roles: ["feature", "merge"], choices: { checks: "many" } },
    { id: "b", roles: ["feature"], choices: { checks: "one" } },
    { id: "c", roles: ["feature"], choices: { checks: "one" } },
  ],
  best: { feature: "a", merge: "a" },
};
const fam = parsePolicies(JSON.stringify(small));

test("the repository's family parses, and every role's best is open to it", () => {
  const f = parsePolicies(readFileSync(POLICIES, "utf8"));
  expect(f.roles).toContain("feature");
  for (const r of f.roles) expect(f.policies.find((p) => p.id === f.best[r])!.roles).toContain(r);
});

test("the family's checks name the first fault", () => {
  const bad = (o: object) => () => parsePolicies(JSON.stringify({ ...small, ...o }));
  expect(bad({ epsilon: 2 })).toThrow(/epsilon/);
  expect(bad({ extra: 1 })).toThrow(/unknown key extra/);
  expect(bad({ policies: [...small.policies, { id: "a", roles: ["feature"], choices: { checks: "one" } }] })).toThrow(/named twice/);
  expect(bad({ policies: [{ id: "a", roles: ["feature", "merge"], choices: { checks: "some" } }] })).toThrow(/choices.checks must be one of one, many/);
  expect(bad({ policies: [{ id: "a", roles: ["feature", "merge"], choices: { checks: "one", reads: "x" } }] })).toThrow(/unknown choice reads/);
  expect(bad({ policies: [{ id: "a", roles: ["boss"], choices: { checks: "one" } }] })).toThrow(/roles must be some of/);
  expect(bad({ best: { feature: "a", merge: "b" } })).toThrow(/best.merge: policy b isn't open to merge/);
  expect(bad({ best: { feature: "a" } })).toThrow(/best.merge must name a policy/);
});

test("pick: mostly the role's best, a trial with chance epsilon, drawn from the others open to the role", () => {
  const count = (role: string, n: number) => {
    const draw = draws(7);
    const seen: Record<string, number> = {};
    for (let i = 0; i < n; i++) { const p = pick(fam, role, draw); seen[`${p.policy.id}${p.trial ? "*" : ""}`] = (seen[`${p.policy.id}${p.trial ? "*" : ""}`] ?? 0) + 1; }
    return seen;
  };
  const f = count("feature", 2000);
  expect(Object.keys(f).sort()).toEqual(["a", "b*", "c*"]);
  expect(Math.abs(f.a! / 2000 - 0.5)).toBeLessThan(0.05);
  expect(Math.abs(f["b*"]! - f["c*"]!) / 2000).toBeLessThan(0.05);
  // merge has no other policy: always the best.
  expect(count("merge", 50)).toEqual({ a: 50 });
  // Seeded picks repeat; an unknown role is refused.
  expect(pick(fam, "feature", draws(3))).toEqual(pick(fam, "feature", draws(3)));
  expect(() => pick(fam, "boss")).toThrow(/no role boss/);
  expect(pick({ ...fam, epsilon: 0 }, "feature", () => 0).trial).toBe(false);
});

test("the brief lines: the record line, then a line per choice", () => {
  expect(briefLines(fam, { policy: fam.policies[1]!, role: "feature", trial: true })).toEqual(["policy: b (role feature, trial)", "- Run layer_check."]);
});

test("a PR body's policy line: replaced, else before the footer, else at the end", () => {
  expect(withPolicy("Text.\n\n🤖 Generated with [Claude Code](x)\n", "c1")).toBe("Text.\n\npolicy: c1\n\n🤖 Generated with [Claude Code](x)\n");
  expect(withPolicy("Text.\n\npolicy: c0\n\nmore", "c1")).toBe("Text.\n\npolicy: c1\n\nmore");
  expect(withPolicy("Text.\n\n", "c1")).toBe("Text.\n\npolicy: c1\n");
  expect(recorded("x\npolicy: c2\n")).toBe("c2");
  expect(recorded("no policy here")).toBeNull();
});

test("main: pick, list, and record through gh", () => {
  const dir = mkdtempSync(join(tmpdir(), "policy-"));
  const path = join(dir, "context.json");
  writeFileSync(path, JSON.stringify(small));
  let out = "", err = "";
  const o = (s: string) => { out += s; }, e = (s: string) => { err += s; };
  const calls: string[][] = [];
  const bodies: Record<string, string> = { "1": "Body.\n", "2": "B\n\npolicy: b\n" };
  const gh: Gh = (args, input) => {
    calls.push(args);
    const n = args.find((a) => a.startsWith("repos/"))!.split("/").at(-1)!;
    if (args.includes("PATCH")) { bodies[n] = JSON.parse(input!).body; return { status: 0, stdout: "", stderr: "" }; }
    return n in bodies ? { status: 0, stdout: `${bodies[n]}\n`, stderr: "" } : { status: 1, stdout: "", stderr: "HTTP 404" };
  };
  expect(main(["pick", "--role", "merge", "--seed", "1"], gh, o, e, path)).toBe(0);
  expect(out).toBe("policy: a (role merge, best)\n- Run each check.\n");
  out = "";
  expect(main(["pick", "--role", "merge", "--seed", "1", "--json"], gh, o, e, path)).toBe(0);
  expect(JSON.parse(out)).toEqual({ id: "a", role: "merge", trial: false, choices: { checks: "many" } });
  out = "";
  expect(main(["list"], gh, o, e, path)).toBe(0);
  expect(out.split("\n")[0]).toBe("a  roles feature,merge  best for feature,merge  checks=many");
  out = "";
  expect(main(["record", "--policy", "b", "1", "2", "3"], gh, o, e, path)).toBe(1);
  expect(bodies["1"]).toBe("Body.\n\npolicy: b\n");
  expect(out).toBe("policy: #1 records b\npolicy: #2 already records b\n");
  expect(err).toContain("#3: HTTP 404");
  expect(calls.filter((c) => c.includes("PATCH"))).toHaveLength(1);
  expect(main(["record", "--policy", "zz", "1"], gh, o, e, path)).toBe(2);
  expect(main(["pick"], gh, o, e, path)).toBe(2);
  expect(main(["pick", "--role", "boss"], gh, o, e, path)).toBe(2);
});

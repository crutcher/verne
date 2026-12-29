/**
 * Context-spend policies (#3448): the checked-in family `docs/policies/context.json`, a pick for each
 * agent run, and its record on the work, so that `pool_report.ts` can group cost per landed layer by
 * policy. No lever is measured by rerunning real work: each is a trial on normal work, recorded.
 *
 *     bun tools/typescript/src/policy.ts list                     the family: each policy's roles and choices
 *     bun tools/typescript/src/policy.ts pick --role R [--seed N] [--json]
 *         a policy for an agent run in role R: the role's best (`best`), or with chance `epsilon` a trial,
 *         drawn evenly from the other policies open to R. It prints `policy: ID (role R, best|trial)` and
 *         the choices' brief lines, for the spawn's brief.
 *     bun tools/typescript/src/policy.ts record --policy ID PR...
 *         writes `policy: ID` into each PR's body (replacing one there; else before the 🤖 footer, else
 *         at the end). `handoff.sh --policy ID` (or VERNE_POLICY) runs it, and puts the same line in
 *         its handoff comment.
 *
 * The file is checked when read (`parsePolicies`): every policy's choices name a known value of every
 * choice, its roles are known, every role has a best open to it, and epsilon is from 0 to 1. Tests:
 * `policy.test.ts`.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";

export const POLICIES = join(ROOT, "docs", "policies", "context.json");
const REPO = "crutcher/verne";

export type Policy = { id: string; roles: string[]; choices: Record<string, string> };
export type Family = { epsilon: number; roles: string[]; choices: Record<string, Record<string, string>>; policies: Policy[]; best: Record<string, string> };

const fail = (what: string): never => { throw new Error(`policies: ${what}`); };
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const noComments = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith("//")));

/** The family, checked; throws naming the first fault. */
export function parsePolicies(source: string): Family {
  let raw: unknown;
  try { raw = JSON.parse(source); } catch (e) { return fail(`not JSON: ${(e as Error).message}`); }
  if (!isObject(raw)) fail("must be an object");
  const o = noComments(raw as Record<string, unknown>);
  for (const k of Object.keys(o)) if (!["epsilon", "roles", "choices", "policies", "best"].includes(k)) fail(`unknown key ${k}`);
  const epsilon = o.epsilon;
  if (typeof epsilon !== "number" || !(epsilon >= 0 && epsilon <= 1)) fail("epsilon must be from 0 to 1");
  if (!Array.isArray(o.roles) || !o.roles.every((r) => typeof r === "string") || !o.roles.length) fail("roles must be a list of names");
  const roles = o.roles as string[];
  if (!isObject(o.choices)) fail("choices must be an object of choice to value to brief line");
  const choices: Record<string, Record<string, string>> = {};
  for (const [c, values] of Object.entries(noComments(o.choices as Record<string, unknown>))) {
    if (!isObject(values) || !Object.values(values).every((v) => typeof v === "string" && v.trim())) fail(`choices.${c} must map each value to a brief line`);
    choices[c] = noComments(values as Record<string, string>);
  }
  if (!Array.isArray(o.policies) || !o.policies.length) fail("policies must be a non-empty list");
  const ids = new Set<string>();
  const policies = (o.policies as unknown[]).map((p, i): Policy => {
    if (!isObject(p)) return fail(`policies[${i}] must be an object`);
    const x = noComments(p);
    const id = typeof x.id === "string" && /^[\w.-]+$/.test(x.id) ? x.id : fail(`policies[${i}].id must be a word`);
    if (ids.has(id)) fail(`policy ${id} is named twice`);
    ids.add(id);
    if (!Array.isArray(x.roles) || !x.roles.length || !x.roles.every((r) => roles.includes(r as string))) fail(`policy ${id}: roles must be some of ${roles.join(", ")}`);
    if (!isObject(x.choices)) fail(`policy ${id}: choices must be an object`);
    const picked = x.choices as Record<string, unknown>;
    for (const c of Object.keys(choices)) {
      if (typeof picked[c] !== "string" || !(picked[c] as string in choices[c]!)) fail(`policy ${id}: choices.${c} must be one of ${Object.keys(choices[c]!).join(", ")}`);
    }
    for (const c of Object.keys(picked)) if (!(c in choices)) fail(`policy ${id}: unknown choice ${c}`);
    return { id, roles: x.roles as string[], choices: picked as Record<string, string> };
  });
  if (!isObject(o.best)) fail("best must map each role to a policy");
  const best = noComments(o.best as Record<string, unknown>) as Record<string, string>;
  for (const r of roles) {
    const b = policies.find((p) => p.id === best[r]);
    if (!b) fail(`best.${r} must name a policy`);
    if (!b!.roles.includes(r)) fail(`best.${r}: policy ${best[r]} isn't open to ${r}`);
  }
  return { epsilon: epsilon as number, roles, choices, policies, best };
}

/** A seeded draw in [0, 1) (mulberry32), so a pick can be repeated. */
export function draws(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Pick = { policy: Policy; role: string; trial: boolean };

/** ε-greedy, stratified by role: the role's best, or with chance ε a trial drawn evenly from the other
 * policies open to the role (the best when there is none). */
export function pick(family: Family, role: string, draw: () => number = Math.random): Pick {
  if (!family.roles.includes(role)) fail(`no role ${role} (${family.roles.join(", ")})`);
  const best = family.policies.find((p) => p.id === family.best[role])!;
  const others = family.policies.filter((p) => p !== best && p.roles.includes(role));
  if (others.length && draw() < family.epsilon) return { policy: others[Math.floor(draw() * others.length)]!, role, trial: true };
  return { policy: best, role, trial: false };
}

/** The pick's lines for a brief: the record line, then a line per choice. */
export function briefLines(family: Family, p: Pick): string[] {
  return [`policy: ${p.policy.id} (role ${p.role}, ${p.trial ? "trial" : "best"})`,
    ...Object.entries(p.policy.choices).map(([c, v]) => `- ${family.choices[c]![v]}`)];
}

/** `body` with one `policy: ID` line: the one there replaced, else put before the 🤖 footer, else at the end. */
export function withPolicy(body: string, id: string): string {
  const line = `policy: ${id}`;
  if (/^policy: .*$/m.test(body)) return body.replace(/^policy: .*$/m, line);
  const footer = body.search(/^🤖 Generated with/m);
  if (footer >= 0) return `${body.slice(0, footer)}${line}\n\n${body.slice(footer)}`;
  return `${body.replace(/\s*$/, "")}\n\n${line}\n`;
}

/** The policy a PR body records, or null. */
export const recorded = (body: string): string | null => /^policy: ([\w.-]+)/m.exec(body)?.[1] ?? null;

export type Gh = (args: string[], input?: string) => { status: number; stdout: string; stderr: string };
const ghCli: Gh = (args, input) => {
  const r = spawnSync("gh", args, { encoding: "utf8", input });
  return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
};

const USAGE = "usage: policy.ts list | pick --role R [--seed N] [--json] | record --policy ID PR...\n";

export function main(argv: string[], gh: Gh = ghCli, out: (s: string) => void = (s) => process.stdout.write(s),
  err: (s: string) => void = (s) => process.stderr.write(s), path = POLICIES): number {
  const [verb, ...rest] = argv;
  let family: Family;
  try { family = parsePolicies(readFileSync(path, "utf8")); } catch (e) { err(`policy.ts: ${path}: ${(e as Error).message}\n`); return 1; }
  const opt = (name: string) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
  if (verb === "list") {
    for (const p of family.policies) {
      const bestFor = family.roles.filter((r) => family.best[r] === p.id);
      out(`${p.id}  roles ${p.roles.join(",")}${bestFor.length ? `  best for ${bestFor.join(",")}` : ""}  ${Object.entries(p.choices).map(([c, v]) => `${c}=${v}`).join(" ")}\n`);
    }
    out(`epsilon ${family.epsilon}\n`);
    return 0;
  }
  if (verb === "pick") {
    const role = opt("--role"), seed = opt("--seed");
    if (!role || (seed !== undefined && !/^\d+$/.test(seed))) { err(USAGE); return 2; }
    let p: Pick;
    try { p = pick(family, role, seed === undefined ? Math.random : draws(Number(seed))); } catch (e) { err(`policy.ts: ${(e as Error).message}\n`); return 2; }
    out(rest.includes("--json") ? `${JSON.stringify({ id: p.policy.id, role, trial: p.trial, choices: p.policy.choices })}\n` : `${briefLines(family, p).join("\n")}\n`);
    return 0;
  }
  if (verb === "record") {
    const id = opt("--policy");
    const prs = rest.filter((a, i) => /^\d+$/.test(a) && rest[i - 1] !== "--policy");
    if (!id || !prs.length) { err(USAGE); return 2; }
    if (!family.policies.some((p) => p.id === id)) { err(`policy.ts: no policy ${id} in ${path}\n`); return 2; }
    let bad = 0;
    for (const pr of prs) {
      const got = gh(["api", `repos/${REPO}/pulls/${pr}`, "--jq", ".body // \"\""]);
      if (got.status !== 0) { err(`policy.ts: #${pr}: ${got.stderr.trim()}\n`); bad++; continue; }
      const body = got.stdout.replace(/\n$/, "");
      const next = withPolicy(body, id);
      if (next === body) { out(`policy: #${pr} already records ${id}\n`); continue; }
      const put = gh(["api", "-X", "PATCH", `repos/${REPO}/pulls/${pr}`, "--input", "-"], JSON.stringify({ body: next }));
      if (put.status !== 0) { err(`policy.ts: #${pr}: ${put.stderr.trim()}\n`); bad++; continue; }
      out(`policy: #${pr} records ${id}\n`);
    }
    return bad ? 1 : 0;
  }
  err(USAGE);
  return 2;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

#!/usr/bin/env bun
/**
 * What `tests/conformance/unsupported/` measures (#1784): each program there is a gap, and its header
 * names the open issue whose work would lift it, on a line of its own:
 *
 *     # Lifted by: #1104
 *
 * (several issues, or an epic, are allowed: `# Lifted by: #29, #1637`). When every issue a program cites
 * has closed, the gap should have closed too: the program runs, and belongs in `run/`, with Julia's output
 * expected; or the citation is stale, and should name the issue that is still open.
 *
 *     bun tools/typescript/src/unsupported.ts           the tally: each cited issue, its state, its programs
 *     bun tools/typescript/src/unsupported.ts --check   every program cites an issue and has its `.refused`
 *                                                       (offline); every cited issue is open (on GitHub)
 *
 * `--check` exits 1 for a missing citation, a missing `.refused`, or a program all of whose issues closed;
 * 2 if the offline checks pass but GitHub can't be asked, as `schedule.py check` does (presubmit warns);
 * 3 if the only closed citations are ones the branch's base had and origin/main has since changed: the
 * branch is behind a PR that lifted or re-cited them, and a rebase clears it (presubmit warns; #2844 and
 * #2481 closed under every branch cut before their last layers).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "../lib/toolkit.ts";

export const DIR = "tests/conformance/unsupported";

const MARK = /^#\s*Lifted by:\s*(.*)$/m;

/** The issues a program's header cites as lifting it, in order; null if it has no `Lifted by:` line. */
export function liftedBy(text: string): number[] | null {
  const m = MARK.exec(text);
  if (!m) return null;
  return [...(m[1] ?? "").matchAll(/#(\d+)/g)].map((x) => Number(x[1]));
}

/** The programs, by file name, each with the issues it cites (null: none cited). */
export function programs(dir: string = join(ROOT, DIR)): Map<string, number[] | null> {
  const out = new Map<string, number[] | null>();
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".jl")).sort()) {
    out.set(f, liftedBy(readFileSync(join(dir, f), "utf8")));
  }
  return out;
}

/** Each cited issue's programs, the issues in ascending order. */
export function tally(ps: Map<string, number[] | null>): Map<number, string[]> {
  const t = new Map<number, string[]>();
  for (const [f, ns] of ps) for (const n of ns ?? []) t.set(n, [...(t.get(n) ?? []), f]);
  return new Map([...t].sort((a, b) => a[0] - b[0]));
}

/** Programs whose issues have all closed, given each issue's state (`OPEN` or `CLOSED`). */
export function stale(ps: Map<string, number[] | null>, state: Map<number, string>): [string, number[]][] {
  const out: [string, number[]][] = [];
  for (const [f, ns] of ps) {
    if (ns && ns.length > 0 && ns.every((n) => state.get(n) === "CLOSED")) out.push([f, ns]);
  }
  return out;
}

/** The issues' states from GitHub, in one GraphQL query; null if GitHub can't be asked. */
export function states(issues: number[]): Map<number, string> | null {
  if (issues.length === 0) return new Map();
  const repo = spawnSync("gh", ["repo", "view", "--json", "owner,name", "--jq", ".owner.login + \" \" + .name"], { cwd: ROOT, encoding: "utf8" });
  if (repo.status !== 0) return null;
  const [owner, name] = repo.stdout.trim().split(" ");
  const fields = issues.map((n) => `i${n}: issueOrPullRequest(number: ${n}) { ... on Issue { state } ... on PullRequest { state } }`).join(" ");
  const q = `query { repository(owner: "${owner}", name: "${name}") { ${fields} } }`;
  const r = spawnSync("gh", ["api", "graphql", "-f", `query=${q}`], { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) return null;
  const data = JSON.parse(r.stdout)?.data?.repository ?? {};
  const out = new Map<number, string>();
  for (const n of issues) {
    const s = data[`i${n}`]?.state;
    if (typeof s === "string") out.set(n, s === "MERGED" ? "CLOSED" : s);
  }
  return out;
}

/**
 * Splits closed-citation findings by whose they are. Each finding is a key and its signature (the
 * issues it cites, as text); `atBase` and `atMain` give the signature at the branch's base and on
 * origin/main (null: not there). A finding is `rebase` when the branch has it as its base did and main
 * has changed it since: main lifted or re-cited it, and the branch only lags. Else it is `mine`: the
 * branch added it, or main has it too (main is broken, and someone must fix it).
 */
export function splitByMain<K>(found: [K, string][], atBase: (k: K) => string | null, atMain: (k: K) => string | null): { mine: K[]; rebase: K[] } {
  const mine: K[] = [];
  const rebase: K[] = [];
  for (const [k, sig] of found) {
    if (atBase(k) === sig && atMain(k) !== sig) rebase.push(k); else mine.push(k);
  }
  return { mine, rebase };
}

/** The commit HEAD forked from origin/main, when HEAD lacks origin/main (a branch behind it); else null. */
export function behindBase(): string | null {
  const has = spawnSync("git", ["merge-base", "--is-ancestor", "origin/main", "HEAD"], { cwd: ROOT });
  if (has.status !== 1) return null;
  const b = spawnSync("git", ["merge-base", "origin/main", "HEAD"], { cwd: ROOT, encoding: "utf8" });
  return b.status === 0 ? b.stdout.trim() : null;
}

/** A file's text at a revision; null if it isn't there. */
export function gitShow(rev: string, path: string): string | null {
  const r = spawnSync("git", ["show", `${rev}:${path}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 });
  return r.status === 0 ? r.stdout : null;
}

export function main(args: string[]): number {
  const ps = programs();
  const t = tally(ps);
  if (!args.includes("--check")) {
    const st = states([...t.keys()]);
    for (const [n, fs] of t) console.log(`#${n}\t${st?.get(n) ?? "?"}\t${fs.length}\t${fs.map((f) => f.replace(/\.jl$/, "")).join(" ")}`);
    const none = [...ps].filter(([, ns]) => !ns || ns.length === 0).map(([f]) => f);
    if (none.length > 0) console.log(`(none)\t-\t${none.length}\t${none.join(" ")}`);
    console.log(`${ps.size} programs, ${t.size} issues${st ? "" : " (states unknown: GitHub can't be asked)"}`);
    return 0;
  }
  let bad = 0;
  for (const [f, ns] of ps) {
    if (!ns || ns.length === 0) { console.log(`${DIR}/${f}: no \`# Lifted by: #N\` line naming the open issue that would lift it`); bad++; }
    if (!existsSync(join(ROOT, DIR, f.replace(/\.jl$/, ".refused")))) { console.log(`${DIR}/${f}: no .refused`); bad++; }
  }
  if (bad > 0) return 1;
  const st = states([...t.keys()]);
  if (st === null) { console.log("unsupported/: every program cites an issue; their states unchecked, since GitHub can't be asked"); return 2; }
  const gone = stale(ps, st);
  const base = behindBase();
  const sig = (rev: string) => (f: string) => { const t = gitShow(rev, `${DIR}/${f}`); return t === null ? null : (liftedBy(t) ?? []).join(","); };
  const { mine, rebase } = base === null
    ? { mine: gone.map(([f]) => f), rebase: [] as string[] }
    : splitByMain(gone.map(([f, ns]) => [f, ns.join(",")]), sig(base), sig("origin/main"));
  const cited = new Map(gone);
  for (const f of mine) {
    console.log(`${DIR}/${f}: ${(cited.get(f) ?? []).map((n) => `#${n}`).join(", ")} closed: if it runs, move it to run/ with Julia's output; else cite the open issue that would lift it`);
  }
  for (const f of rebase) {
    console.log(`${DIR}/${f}: ${(cited.get(f) ?? []).map((n) => `#${n}`).join(", ")} closed, and origin/main has moved or re-cited it since this branch's base: rebase onto origin/main`);
  }
  if (mine.length > 0) return 1;
  if (rebase.length > 0) return 3;
  console.log(`${ps.size} unsupported programs, each lifted by an open issue (${t.size} issues)`);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

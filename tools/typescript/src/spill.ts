#!/usr/bin/env bun
/**
 * The spill log's one place (#1743; docs/META_CYCLE.md, "A spill"): every spill candidate, whoever
 * wrote it and in whichever worktree, ends up as a numbered file in the main checkout's git-ignored
 * `scratch/spill/`, where the parsimony pass reviews them.
 *
 *     bun tools/typescript/src/spill.ts add --kind KIND --cost COST [--when WHEN] [--from WHO] [--issues '#A #B'] SLUG < BODY
 *         writes one candidate, `NNN-SLUG.md`, with the body on stdin (Doing, Missed, Found by, Index fix).
 *         A `cross-conflict` (time lost to another PR's change: a rebase, a conflict, a re-proof) names
 *         the colliding issues with `--issues`; the two-pass planner reads that line and pushes the
 *         later of them back by the cost (`lib/plan.ts`'s `spillCollisions`, #3382).
 *     bun tools/typescript/src/spill.ts report [--from WHO] < REPORT
 *         files each spill of an agent's report: the items of its "Spills" section (below). A report
 *         with no such section, or one that says "none", files nothing.
 *     bun tools/typescript/src/spill.ts collect [--dry-run]
 *         moves every file in the other worktrees' `scratch/spill/` here, renumbered, with the
 *         worktree it came from. A file with no front matter is kept whole, as kind `unsorted`.
 *     bun tools/typescript/src/spill.ts count
 *         the candidates by kind, with the cost each names: the parsimony pass's count.
 *
 * `scratch/` is git-ignored and each worktree has its own, so a spill written in a pool worktree is
 * seen by nobody else. A pool agent therefore ends its report with its spills, and the coordinator
 * pipes the report through `report`; `collect` picks up what was written to a worktree's folder all
 * the same. Run `collect` and `count` at each parsimony pass.
 *
 * A report's section is a heading or bold line that starts with "Spills", then one list item per
 * spill, up to the next heading or bold line:
 *
 *     ## Spills
 *     - kind: tool-surprise; cost: 10 min; when: 2026-12-25, #1801
 *       Doing: a probe of closure names. Missed: plain `julia` outside the repository is 1.13.
 *       Found by: printing VERSION. Index fix: a PITFALLS entry.
 *     - `schedule.py review` takes minutes per call.
 *
 * An item's first line may give `kind:`, `cost:`, `when:` and `issues:`, separated by `;`. An item without them
 * is kept as it is, as kind `unsorted`: a spill said loosely is still worth more than one not said.
 *
 * Numbers are never reused: PITFALLS cites spills by number after their files are deleted. The next
 * number is one past the largest of the files here, `scratch/spill/.last`, and the numbers cited in
 * `docs/` and the verne skill.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";

/** The kinds META_CYCLE.md names, and `unsorted` for a spill whose kind nobody gave. */
export const KINDS = ["missing-index", "missing-doc", "wrong-assumption", "name-collision", "tool-surprise", "tooling-repair", "feature-gap",
  "cross-conflict", "idle-slot", "stale-wake", "replan-churn", "costly-hold", "unsorted"] as const;
export type Kind = (typeof KINDS)[number];

export class SpillError extends Error {}

/** A candidate: its front matter and body. */
export type Spill = { kind: Kind; cost: string; when: string; from: string; body: string; issues?: string };

const isKind = (k: string): k is Kind => (KINDS as readonly string[]).includes(k);

/** A file name's slug: lower-case words joined by `-`, at most 48 characters. */
export function slug(text: string): string {
  const s = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  return s === "" ? "spill" : s;
}

/** A candidate as its file's text. */
export function render(s: Spill): string {
  const from = s.from === "" ? "" : `from: ${s.from}\n`;
  const issues = s.issues ? `issues: ${s.issues}\n` : "";
  return `---\nstatus: candidate\nkind: ${s.kind}\ncost: ${s.cost}\nwhen: ${s.when}\n${issues}${from}---\n${s.body.trim()}\n`;
}

/** A file's front matter and body; null if it has none. */
export function parse(text: string): { fields: Record<string, string>; body: string } | null {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) return null;
  const fields: Record<string, string> = {};
  for (const line of (m[1] as string).split("\n")) {
    const at = line.indexOf(":");
    if (at > 0) fields[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return { fields, body: m[2] as string };
}

/**
 * The spills of a report: the list items of its "Spills" section. `today` is the `when` of an item
 * that gives none.
 */
export function reportSpills(report: string, from: string, today: string): Spill[] {
  const lines = report.split("\n");
  const start = lines.findIndex((l) => /^\s*(#+\s*|\*\*)spills?\b/i.test(l));
  if (start < 0) return [];
  const heading = /^\s*(#+\s|\*\*[^*]+\*\*:?\s*$)/;
  const section: string[] = [];
  // What follows the title on its own line ("**Spills:** none") is part of the section.
  const rest = (lines[start] as string).replace(/^\s*(#+\s*|\*\*)spills?\b[*:\s]*/i, "");
  if (rest.trim() !== "") section.push(rest);
  for (const line of lines.slice(start + 1)) {
    if (heading.test(line) || /^\s*\*\*[A-Z][^*]*:\*\*/.test(line)) break;
    section.push(line);
  }
  const items: string[][] = [];
  for (const line of section) {
    if (/^\s{0,1}[-*]\s+/.test(line)) items.push([line.replace(/^\s{0,1}[-*]\s+/, "")]);
    else if (items.length > 0) (items[items.length - 1] as string[]).push(line.replace(/^ {1,2}/, ""));
  }
  return items
    .map((item) => {
      const first = item[0] as string;
      const fields: Record<string, string> = {};
      // The first line is front matter only if every `;` part of it is `kind:`, `cost:`, `when:` or `issues:`.
      const parts = first.split(";").map((p) => /^\s*(kind|cost|when|issues):\s*(.+?)\s*$/.exec(p));
      const header = parts.every((p) => p !== null);
      if (header) for (const p of parts) fields[(p as RegExpExecArray)[1] as string] = (p as RegExpExecArray)[2] as string;
      const body = (header ? item.slice(1) : item).join("\n").trim();
      const kind = fields.kind !== undefined && isKind(fields.kind) ? fields.kind : "unsorted";
      return { kind, cost: fields.cost ?? "?", when: fields.when ?? today, from, body, ...(fields.issues ? { issues: fields.issues } : {}) } satisfies Spill;
    })
    .filter((s) => s.body !== "" && !/^none\.?$/i.test(s.body));
}

/** The spill numbers a text cites: `spill 004`, `spills 013 and 060`, `spills 023, 024`. */
export function cited(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/\bspills?\s+(\d{3}(?:(?:,\s*|\s+and\s+|,\s+and\s+)\d{3})*)/gi)) {
    for (const n of (m[1] as string).matchAll(/\d{3}/g)) out.push(Number(n[0]));
  }
  return out;
}

/** The files that cite spills by number, from the root. */
const CITING = ["docs", "strategies", ".claude/skills", "tools/README.md", "crates"];

/** The largest spill number cited in the repository's own text. */
export function largestCited(root: string = ROOT): number {
  const done = spawnSync("git", ["grep", "-h", "-i", "-E", "spills? [0-9]{3}", "--", ...CITING], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  return Math.max(0, ...cited(done.stdout ?? ""));
}

const numberOf = (name: string): number | null => {
  const m = /^(\d{3,})-/.exec(name);
  return m ? Number(m[1]) : null;
};

/** The candidates' files in a folder, in order. */
export function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => !n.startsWith(".") && statSync(join(dir, n)).isFile())
    .sort();
}

/** The next number in `dir`: one past the largest of its files, its `.last`, and `floor`. */
export function nextNumber(dir: string, floor: number): number {
  const last = existsSync(join(dir, ".last")) ? Number(readFileSync(join(dir, ".last"), "utf8").trim()) || 0 : 0;
  return Math.max(floor, last, ...files(dir).map((n) => numberOf(n) ?? 0)) + 1;
}

/** Writes a candidate's text into `dir` under the next number, and returns its file's name. */
export function file(dir: string, text: string, name: string, floor: number): string {
  mkdirSync(dir, { recursive: true });
  const n = nextNumber(dir, floor);
  const out = `${String(n).padStart(3, "0")}-${slug(name)}.md`;
  writeFileSync(join(dir, out), text);
  writeFileSync(join(dir, ".last"), `${n}\n`);
  return out;
}

/** The checkouts of this repository: the main one first, then each other worktree. */
export function worktrees(root: string = ROOT): string[] {
  const done = spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: root, encoding: "utf8" });
  if (done.status !== 0) throw new SpillError(`git worktree list failed: ${done.stderr.trim()}`);
  return done.stdout
    .split("\n")
    .filter((l) => l.startsWith("worktree "))
    .map((l) => l.slice("worktree ".length));
}

/**
 * Moves each file of the other checkouts' `scratch/spill/` into `main`'s, renumbered. A file with
 * front matter gains `from:` (the checkout's folder name) if it has none; any other file is kept
 * whole as the body of an `unsorted` candidate. Returns a line per file moved, or that would be.
 */
export function collect(main: string, others: string[], floor: number, today: string, dryRun = false): string[] {
  const dir = join(main, "scratch/spill");
  const out: string[] = [];
  for (const tree of others) {
    const theirs = join(tree, "scratch/spill");
    for (const name of files(theirs)) {
      const text = readFileSync(join(theirs, name), "utf8");
      if (text.trim() === "") continue;
      const read = parse(text);
      const from = basename(tree);
      let entry: string;
      if (read === null) entry = render({ kind: "unsorted", cost: "?", when: today, from, body: text });
      else if (read.fields.from !== undefined) entry = text;
      else entry = text.replace(/^---\n([\s\S]*?)\n---/, (_, fields: string) => `---\n${fields}\nfrom: ${from}\n---`);
      const title = name.replace(/^\d+-/, "").replace(/\.md$/, "");
      if (dryRun) {
        out.push(`would move ${join(theirs, name)}`);
        continue;
      }
      const made = file(dir, entry, title, floor);
      rmSync(join(theirs, name));
      out.push(`${join(theirs, name)} -> scratch/spill/${made}`);
    }
  }
  return out;
}

/** The candidates of a folder by kind: a line per kind with its count and the costs named. */
export function count(dir: string): string[] {
  const by = new Map<string, string[]>();
  for (const name of files(dir)) {
    const read = parse(readFileSync(join(dir, name), "utf8"));
    const kind = read?.fields.kind ?? "unsorted";
    by.set(kind, [...(by.get(kind) ?? []), read?.fields.cost ?? "?"]);
  }
  const total = [...by.values()].reduce((n, c) => n + c.length, 0);
  const rows = [...by.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  return [`${total} spill candidates in ${dir}`, ...rows.map(([kind, costs]) => `${String(costs.length).padStart(4)}  ${kind}  (${costs.join(", ")})`)];
}

const USAGE = `usage: bun tools/typescript/src/spill.ts add --kind KIND --cost COST [--when WHEN] [--from WHO] [--issues '#A #B'] SLUG < BODY
       bun tools/typescript/src/spill.ts report [--from WHO] < REPORT
       bun tools/typescript/src/spill.ts collect [--dry-run]
       bun tools/typescript/src/spill.ts count`;

export type Io = { out: (line: string) => void; err: (line: string) => void; stdin: () => string };
/** Where the tool works: the main checkout, the other checkouts, the largest number cited, and today. */
export type Place = { main: string; others: string[]; floor: number; today: string };

function place(): Place {
  const [main = ROOT, ...others] = worktrees();
  return { main, others, floor: largestCited(), today: new Date().toISOString().slice(0, 10) };
}

export function main(argv: string[], io: Io, where: () => Place = place): number {
  const [verb, ...rest] = argv;
  const flags: Record<string, string> = {};
  const words: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i] as string;
    if (a === "--dry-run") flags["dry-run"] = "yes";
    else if (a.startsWith("--")) {
      const v = rest[++i];
      if (v === undefined) {
        io.err(`error: ${a} needs a value`);
        return 2;
      }
      flags[a.slice(2)] = v;
    } else words.push(a);
  }
  try {
    if (verb === "add" && words.length === 1 && flags.kind !== undefined && flags.cost !== undefined) {
      if (!isKind(flags.kind)) throw new SpillError(`no kind \`${flags.kind}\`: the kinds are ${KINDS.join(", ")}`);
      const body = io.stdin();
      if (body.trim() === "") throw new SpillError("no body on stdin: say what you were doing, what was missed, how it was found, and the index fix");
      const w = where();
      const spill: Spill = { kind: flags.kind, cost: flags.cost, when: flags.when ?? w.today, from: flags.from ?? "", body,
        ...(flags.issues !== undefined ? { issues: flags.issues } : {}) };
      io.out(`scratch/spill/${file(join(w.main, "scratch/spill"), render(spill), words[0] as string, w.floor)}`);
      return 0;
    }
    if (verb === "report" && words.length === 0) {
      const w = where();
      const spills = reportSpills(io.stdin(), flags.from ?? "", w.today);
      for (const s of spills) io.out(`scratch/spill/${file(join(w.main, "scratch/spill"), render(s), (s.body.split("\n")[0] as string).replace(/^\*{0,2}Doing:?\*{0,2}\s*/i, ""), w.floor)}`);
      if (spills.length === 0) io.out("no spills in the report");
      return 0;
    }
    if (verb === "collect" && words.length === 0) {
      const w = where();
      const moved = collect(w.main, w.others, w.floor, w.today, flags["dry-run"] !== undefined);
      for (const m of moved) io.out(m);
      if (moved.length === 0) io.out("no spills in the other worktrees");
      return 0;
    }
    if (verb === "count" && words.length === 0) {
      for (const line of count(join(where().main, "scratch/spill"))) io.out(line);
      return 0;
    }
  } catch (e) {
    if (e instanceof SpillError) {
      io.err(`error: ${e.message}`);
      return 2;
    }
    throw e;
  }
  io.err(USAGE);
  return 2;
}

if (import.meta.main) process.exit(main(process.argv.slice(2), { out: (l) => console.log(l), err: (l) => console.error(l), stdin: () => readFileSync(0, "utf8") }));

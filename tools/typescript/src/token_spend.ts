#!/usr/bin/env bun
/**
 * Where agents' tokens go (#2818): reads a coordinator session's subagent transcripts and prints the
 * measurements #2818 ranked its approaches by, so they can be taken again after a change.
 *
 *     bun tools/typescript/src/token_spend.ts                    the newest session with subagents
 *     bun tools/typescript/src/token_spend.ts --session 51006808 a session, by its id's prefix (repeatable)
 *     bun tools/typescript/src/token_spend.ts --since 2026-12-27T00:00Z   only agents started since then
 *     bun tools/typescript/src/token_spend.ts --project DIR      transcripts elsewhere than this checkout's
 *                                                                ~/.claude/projects/ directory
 *
 * What it prints, all from the transcripts' usage fields and tool calls (no text is kept):
 * - spend by agent class (feature, merge, meta: from each agent's description) in **weighted units**:
 *   base input 1, cache reads 0.1, cache writes 2, output 5, the standard price ratios;
 * - context per call, calls per agent, compactions, and a feature agent's calls and context at its first
 *   write (Edit, Write, `cat >`, `sed -i`): how much orientation it carries;
 * - spend by tool family, two views of the same spend: the API calls that issued the family's tools, and
 *   its results re-read by later calls (a result's characters / 2.2 tokens, written once, then read by
 *   each later call before the next compaction);
 * - adoption of the measures #2818 chose: lookups through `where.ts`, `lemmas.ts` and `symbol_index.ts`
 *   against `grep`s, filtered runs, state comments, and the share of API calls that make more than one
 *   tool call at once.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";

const USAGE = "usage: bun tools/typescript/src/token_spend.ts [--session ID]... [--since ISO] [--project DIR]";
/** Weights relative to a base input token. */
export const WEIGHT = { inp: 1, cr: 0.1, cw: 2, out: 5 } as const;
/** Characters per token, measured on #2818 (median 2.13 over 6,418 steps that each added one large result). */
export const CHARS_PER_TOKEN = 2.2;

export type Call = { seg: number; inp: number; cr: number; cw: number; out: number; tools: number; ts: string };
export type Result = { family: string; chars: number; call: number; seg: number; carry: number };
export type Agent = { id: string; cls: string; calls: Call[]; results: Result[]; firstWrite: number | null; uses: string[] };

/** An agent's class, from its description: a merge lane, a feature agent (pool slot, agent id or issue), or meta. */
export function classify(desc: string): string {
  if (/merge (lane|coord)/i.test(desc)) return "merge";
  if (/^(pool-\d+|agent-a\w+|#\d+)/.test(desc)) return "feature";
  return "meta";
}

/** The family a tool call belongs to: the tool, or for Bash what the command mostly does. */
export function family(tool: string, input: Record<string, unknown>): string {
  if (tool !== "Bash") return tool.startsWith("mcp__") ? `mcp:${tool.split("__")[1]}` : tool;
  let c = String(input.command ?? "");
  c = c.replace(/^\s*cd\s+\S+\s*(&&|;)\s*/, "").replace(/^(\w+=\S+\s+)+/, "").replace(/^timeout\s+\d+\s+/, "");
  const fams: [RegExp, string][] = [
    [/tools\/typescript\/src\/where\.ts/, "where.ts"],
    [/tools\/shell\/quiet\.sh|tools\/typescript\/src\/quiet\.ts/, "quiet.sh"],
    [/\.dev\b/, ".dev goals"],
    [/difftest/, "difftest"],
    [/presubmit/, "presubmit"],
    [/(^|[\s;&|(])bazel\s+(build|test)/, "bazel build/test"],
    [/(^|[\s;&|(])bazel\b/, "bazel other"],
    [/^gh\s+(issue|pr)\s+(view|list|diff|checks)|^gh\s+api\s+\S*(issues|pulls|comments)(?![\s\S]*(-X\s*(POST|PATCH)|-f body))/, "gh read"],
    [/^gh\s/, "gh write/other"],
    [/^git\s+(show|diff|log)/, "git show/diff/log"],
    [/^git\s+grep/, "search (grep/find/ls)"],
    [/^git\s/, "git other"],
    [/^(sed\s+-n|cat\s+(-n\s+)?[^>]|head|tail|awk|nl\s)/, "read slice (sed/cat/head)"],
    [/^(grep|rg|find|ls|wc)\b/, "search (grep/find/ls)"],
    [/^(cat\s*>|sed\s+-i|tee|perl\s+-[pi])/, "write (cat >/sed -i)"],
    [/^python3\s+(-I\s+)?(-c|-\s|-$)/, "inline python"],
    [/tools\/(python|typescript|shell)\//, "repo tools"],
    [/julia/, "julia"],
    [/^(sleep|until|while)/, "poll/wait"],
  ];
  for (const [re, f] of fams) if (re.test(c)) return f;
  return "bash other";
}

const WRITES = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit", "write (cat >/sed -i)"]);

function text(c: unknown): string {
  if (typeof c === "string") return c;
  if (!Array.isArray(c)) return "";
  return c
    .map((b) => (b?.type === "text" ? String(b.text ?? "") : b?.type === "image" ? "X".repeat(6000) : JSON.stringify(b)))
    .join("\n");
}

/** One agent's calls and results, from its transcript's lines. */
export function readAgent(id: string, desc: string, lines: string[]): Agent {
  const calls: Call[] = [];
  const byRequest = new Map<string, Call>();
  const toolUse = new Map<string, { family: string; call: number }>();
  const pending: { id: string; chars: number; seg: number; after: number }[] = [];
  const uses: string[] = [];
  let seg = 0;
  let firstWrite: number | null = null;
  for (const line of lines) {
    let d: any;
    try {
      d = JSON.parse(line);
    } catch {
      continue;
    }
    if (d.type === "system" && d.subtype === "compact_boundary") seg += 1;
    else if (d.type === "assistant") {
      const m = d.message ?? {};
      const rid = d.requestId ?? m.id;
      let c = byRequest.get(rid);
      if (!c) {
        const u = m.usage ?? {};
        c = { seg, inp: u.input_tokens ?? 0, cr: u.cache_read_input_tokens ?? 0, cw: u.cache_creation_input_tokens ?? 0, out: u.output_tokens ?? 0, tools: 0, ts: d.timestamp ?? "" };
        byRequest.set(rid, c);
        calls.push(c);
      }
      for (const b of m.content ?? []) {
        if (b?.type !== "tool_use") continue;
        const f = family(b.name ?? "?", b.input ?? {});
        c.tools += 1;
        toolUse.set(b.id, { family: f, call: calls.length - 1 });
        if (b.name === "Bash") uses.push(String(b.input?.command ?? "").slice(0, 2000));
        if (WRITES.has(f) && firstWrite === null) firstWrite = calls.length - 1;
      }
    } else if (d.type === "user" && Array.isArray(d.message?.content)) {
      for (const b of d.message.content) {
        if (b?.type === "tool_result") pending.push({ id: b.tool_use_id, chars: text(b.content).length, seg, after: calls.length - 1 });
      }
    }
  }
  const lastOfSeg = new Map<number, number>();
  calls.forEach((c, i) => lastOfSeg.set(c.seg, i));
  const results = pending.map((r): Result => {
    const t = toolUse.get(r.id) ?? { family: "?", call: -1 };
    return { family: t.family, chars: r.chars, call: t.call, seg: r.seg, carry: Math.max(0, (lastOfSeg.get(r.seg) ?? r.after) - r.after) };
  });
  return { id, cls: classify(desc), calls, results, firstWrite, uses };
}

export const cost = (c: { inp: number; cr: number; cw: number; out: number }) =>
  c.inp * WEIGHT.inp + c.cr * WEIGHT.cr + c.cw * WEIGHT.cw + c.out * WEIGHT.out;
const ctx = (c: Call) => c.inp + c.cr + c.cw;

function quantile(xs: number[], q: number): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0;
}
const k = (n: number) => `${Math.round(n / 1000)}k`;
const M = (n: number) => `${(n / 1e6).toFixed(1)}M`;
const pct = (a: number, b: number) => `${b ? ((100 * a) / b).toFixed(1) : "0.0"}%`;

/** Adoption counters: a name and the Bash commands it counts. */
export const ADOPTION: [string, RegExp][] = [
  ["where.ts lookups", /tools\/typescript\/src\/where\.ts/],
  ["lemmas.ts / symbol_index.ts", /tools\/(typescript\/src|python)\/(lemmas|symbol_index)\.(ts|py)/],
  ["quiet.sh runs", /tools\/shell\/quiet\.sh|tools\/typescript\/src\/quiet\.ts/],
  ["state.ts / state comments", /tools\/typescript\/src\/state\.ts|verne-state/],
];

/** The report's lines for `agents`. */
export function report(agents: Agent[]): string[] {
  const out: string[] = [];
  const calls = agents.flatMap((a) => a.calls);
  const total = calls.reduce((s, c) => s + cost(c), 0);
  const sum = (key: "inp" | "cr" | "cw" | "out") => calls.reduce((s, c) => s + c[key], 0);
  out.push(`## ${agents.length} agents, ${calls.length} API calls, ${M(total)} weighted units`);
  out.push(`weighted by kind: cache reads ${pct(sum("cr") * WEIGHT.cr, total)}, cache writes ${pct(sum("cw") * WEIGHT.cw, total)}, output ${pct(sum("out") * WEIGHT.out, total)}`);
  out.push("", "| class | agents | API calls | weighted | share | median per agent |", "|---|---|---|---|---|---|");
  for (const cls of ["feature", "merge", "meta"]) {
    const as = agents.filter((a) => a.cls === cls);
    if (!as.length) continue;
    const per = as.map((a) => a.calls.reduce((s, c) => s + cost(c), 0));
    const w = per.reduce((s, x) => s + x, 0);
    out.push(`| ${cls} | ${as.length} | ${as.reduce((s, a) => s + a.calls.length, 0)} | ${M(w)} | ${pct(w, total)} | ${M(quantile(per, 0.5))} |`);
  }
  const contexts = calls.map(ctx);
  out.push("", `context per call: median ${k(quantile(contexts, 0.5))}, p90 ${k(quantile(contexts, 0.9))}`);
  out.push(`calls per agent: median ${quantile(agents.map((a) => a.calls.length), 0.5)}, p90 ${quantile(agents.map((a) => a.calls.length), 0.9)}`);
  const before: number[] = [];
  for (const a of agents) a.calls.forEach((c, i) => i && c.seg !== a.calls[i - 1]?.seg && before.push(ctx(a.calls[i - 1] as Call)));
  out.push(`compactions: ${before.length} in ${agents.filter((a) => a.calls.some((c) => c.seg > 0)).length} agents; context just before, median ${k(quantile(before, 0.5))}`);
  const feature = agents.filter((a) => a.cls === "feature" && a.firstWrite !== null);
  if (feature.length) {
    const at = feature.map((a) => ctx(a.calls[a.firstWrite ?? 0] as Call));
    out.push(`feature agents' first write: after a median of ${quantile(feature.map((a) => a.firstWrite ?? 0), 0.5)} calls, at ${k(quantile(at, 0.5))} of context (p75 ${k(quantile(at, 0.75))})`);
  }
  // Families: the calls that issued them (a call's cost shared among its tool calls), and their results carried.
  const issuing = new Map<string, number>();
  const carried = new Map<string, { n: number; tok: number; w: number }>();
  for (const a of agents) {
    for (const r of a.results) {
      const c = a.calls[r.call];
      if (c) issuing.set(r.family, (issuing.get(r.family) ?? 0) + cost(c) / Math.max(1, c.tools));
      const tok = r.chars / CHARS_PER_TOKEN;
      const f = carried.get(r.family) ?? { n: 0, tok: 0, w: 0 };
      f.n += 1;
      f.tok += tok;
      f.w += tok * WEIGHT.cw + tok * r.carry * WEIGHT.cr;
      carried.set(r.family, f);
    }
  }
  out.push("", "| family | results | mean tokens | issuing calls | results carried |", "|---|---|---|---|---|");
  for (const [f, v] of [...carried].sort((x, y) => (issuing.get(y[0]) ?? 0) - (issuing.get(x[0]) ?? 0)).slice(0, 14)) {
    out.push(`| ${f} | ${v.n} | ${Math.round(v.tok / v.n)} | ${pct(issuing.get(f) ?? 0, total)} | ${pct(v.w, total)} |`);
  }
  const multi = calls.filter((c) => c.tools > 1).length;
  const withTools = calls.filter((c) => c.tools > 0).length;
  out.push("", `parallel: ${pct(multi, withTools)} of API calls with a tool call make more than one`);
  const commands = agents.flatMap((a) => a.uses);
  const searches = carried.get("search (grep/find/ls)")?.n ?? 0;
  out.push(`adoption (Bash commands): ${ADOPTION.map(([name, re]) => `${name} ${commands.filter((c) => re.test(c)).length}`).join(", ")}; against ${searches} searches by grep, find or ls`);
  return out;
}

/** This checkout's transcripts: `~/.claude/projects/` and the main checkout's path, `/` and `.` as `-`. */
export function projectDir(root: string = ROOT): string {
  const common = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: root, encoding: "utf8" }).stdout.trim();
  const main = common ? dirname(common) : root;
  return join(homedir(), ".claude", "projects", main.replace(/[/.]/g, "-"));
}

/** The agents of `sessions` (by id prefix; the newest with subagents if none), started at or after `since`. */
export function loadAgents(project: string, sessions: string[], since?: string): Agent[] {
  const dirs = readdirSync(project).filter((d) => existsSync(join(project, d, "subagents")));
  const chosen = sessions.length
    ? dirs.filter((d) => sessions.some((s) => d.startsWith(s)))
    : dirs.sort((a, b) => statSync(join(project, b, "subagents")).mtimeMs - statSync(join(project, a, "subagents")).mtimeMs).slice(0, 1);
  const out: Agent[] = [];
  for (const d of chosen) {
    const sub = join(project, d, "subagents");
    for (const f of readdirSync(sub).filter((n) => /^agent-.*\.jsonl$/.test(n)).sort()) {
      const metaPath = join(sub, f.replace(/\.jsonl$/, ".meta.json"));
      let desc = "";
      try {
        desc = String(JSON.parse(readFileSync(metaPath, "utf8")).description ?? "");
      } catch {}
      const a = readAgent(basename(f, ".jsonl").slice(6), desc, readFileSync(join(sub, f), "utf8").split("\n"));
      if (!a.calls.length || (since && (a.calls[0]?.ts ?? "") < since)) continue;
      out.push(a);
    }
  }
  return out;
}

export function main(argv: string[]): number {
  const sessions: string[] = [];
  let since: string | undefined;
  let project: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if ((a === "--session" || a === "--since" || a === "--project") && v !== undefined) {
      if (a === "--session") sessions.push(v);
      else if (a === "--since") since = new Date(v).toISOString();
      else project = v;
      i++;
    } else {
      console.error(USAGE);
      return 2;
    }
  }
  const dir = project ?? projectDir();
  if (!existsSync(dir)) {
    console.error(`no transcripts at ${dir}`);
    return 1;
  }
  const agents = loadAgents(dir, sessions, since);
  if (!agents.length) {
    console.error("no agents with calls found");
    return 1;
  }
  for (const l of report(agents)) console.log(l);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

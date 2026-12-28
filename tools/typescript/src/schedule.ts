#!/usr/bin/env bun
/**
 * The schedule's verbs in TypeScript (#829). It starts with the two-pass planner (#3382; docs/PLANNING.md,
 * "Two passes"). Everything else is still `tools/python/schedule.py`.
 *
 *     bun tools/typescript/src/schedule.ts plan [--edges FILE] [--all] [--json OUT]
 *
 * `plan` reads the project's open issues in rank order. Pass 1 takes their blocked-by links. Pass 2
 * takes the weak edges in `docs/weak_edges.json` (`--edges` for another file): blast radius, the soft
 * lowering → eval edge, meta payback and collisions, all in agent-hours (`lib/plan.ts`). It prints the
 * planned order of the items that carry a weak edge or wait on a blocker: each one's place, its place in
 * the rank order, and the reasons, so that every move can be audited. `--all` lists every task, and
 * `--json` writes the whole plan. It writes nothing to GitHub: the order is a report until `sync`
 * applies it (#3382, layer b).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { adjustments, parseEdges, plan, report } from "../lib/plan.ts";
import { type Gh, ghCli, project, scheduled } from "../lib/schedule.ts";

export const EDGES = "docs/weak_edges.json";
/** The summary counts moves of this many places or more: a shift of one or two is others' moves. */
export const FAR = 5;

export interface Io { out(text: string): void; err(text: string): void }
const realIo: Io = { out: t => process.stdout.write(t), err: t => process.stderr.write(t) };

const USAGE = "usage: schedule.ts plan [--edges FILE] [--all] [--json OUT]\n";

export function main(argv: string[], gh: Gh = ghCli, io: Io = realIo): number {
  const [verb, ...rest] = argv;
  if (verb !== "plan") { io.err(USAGE); return 2; }
  let edgesPath = EDGES, all = false, json: string | null = null;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (a === "--all") all = true;
    else if ((a === "--edges" || a === "--json") && i + 1 < rest.length) { if (a === "--edges") edgesPath = rest[++i]!; else json = rest[++i]!; }
    else { io.err(USAGE); return 2; }
  }
  let edges;
  try { edges = parseEdges(readFileSync(edgesPath, "utf8")); } catch (e) { io.err(`schedule.ts: ${edgesPath}: ${(e as Error).message}\n`); return 1; }
  const proj = project(gh);
  const rows = scheduled(gh, proj);
  const defaultHours = proj.actuals?.median[0] || 1;
  const adjusted = adjustments(rows, edges, new Set(rows.map(r => r.number)));
  const planned = plan(rows, adjusted, defaultHours);
  if (json !== null) writeFileSync(json, JSON.stringify({ edges: edgesPath, default_hours: defaultHours, plan: planned }, null, 1) + "\n");
  const lines = report(planned, all);
  const far = planned.filter(p => Math.abs(p.place - p.first) >= FAR);
  const up = far.filter(p => p.place < p.first).length;
  const active = edges.radii.filter(r => rows.some(x => x.number === r.barrier));
  io.out(lines.join("\n") + (lines.length ? "\n" : "")
    + `${planned.length} tasks; ${adjusted.size} carry weak edges; pass 2 moves ${far.length} by ${FAR} places or more `
    + `(${up} up, ${far.length - up} down) from pass 1's order `
    + `(an unestimated task costs ${defaultHours} h). Radii in force: `
    + `${active.length ? active.map(r => `${r.name} (#${r.barrier})`).join(", ") : "none"}. A report: nothing was written.\n`);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

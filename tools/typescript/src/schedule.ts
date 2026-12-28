#!/usr/bin/env bun
/**
 * The schedule's verbs in TypeScript (#829). It starts with the two-pass planner (#3382; docs/PLANNING.md,
 * "Two passes"). Everything else is still `tools/python/schedule.py`.
 *
 *     bun tools/typescript/src/schedule.ts plan [--edges FILE] [--spills DIR] [--rows FILE] [--all] [--json OUT]
 *
 * `plan` reads the project's open issues in rank order. Pass 1 takes their blocked-by links. Pass 2
 * takes the weak edges in `docs/weak_edges.json` (`--edges` for another file): blast radius, the soft
 * lowering → eval edge, meta payback and collisions, all in agent-hours (`lib/plan.ts`), and a blocker
 * inherits its dependents' largest pull. `--spills DIR` adds the collisions the spill log records (the
 * main checkout's `scratch/spill`): each `cross-conflict` entry with an `issues:` line, its minutes
 * decayed by age to the run's time (`spill_half_life_days`). It prints the
 * planned order of the items that carry a weak edge or wait on a blocker: each one's place, its place in
 * the rank order, and the reasons, so that every move can be audited. `--all` lists every task, and
 * `--json` writes the whole plan. It writes nothing to GitHub. `--rows FILE` takes the rows from a file
 * in place of the project: `{"default_hours": H, "rows": [...]}`, each row with `number`, `title`,
 * `labels`, `epic`, `blockers`, `estimate`, `saves` and `subs`, in rank order. `schedule.py sync
 * --weak-edges` calls it that way, on the rows it has read already, and packs the iterations in the
 * planned order (#3382, layer b).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { adjustments, loadEdges, plan, type PlanRow, report } from "../lib/plan.ts";
import { type Gh, ghCli, project, scheduled } from "../lib/schedule.ts";

export const EDGES = "docs/weak_edges.json";
/** The summary counts moves of this many places or more: a shift of one or two is others' moves. */
export const FAR = 5;

export interface Io { out(text: string): void; err(text: string): void }
const realIo: Io = { out: t => process.stdout.write(t), err: t => process.stderr.write(t) };

/** `--rows`' file: the rows in rank order and an unestimated task's hours (1 if unset). Throws on a row
 * that lacks a field the planner reads. */
export function readRows(source: string): { rows: PlanRow[]; defaultHours: number } {
  const o = JSON.parse(source);
  if (!o || !Array.isArray(o.rows)) throw new Error("must be an object with a list `rows`");
  const rows = o.rows.map((r: any, i: number): PlanRow => {
    if (!Number.isInteger(r?.number) || typeof r.title !== "string" || !Array.isArray(r.labels) || !Array.isArray(r.blockers)) {
      throw new Error(`rows[${i}]: needs number, title, labels and blockers`);
    }
    return { number: r.number, title: r.title, labels: r.labels, epic: !!r.epic, blockers: r.blockers,
      estimate: r.estimate ?? null, saves: r.saves ?? null, subs: r.subs ?? [] };
  });
  return { rows, defaultHours: typeof o.default_hours === "number" && o.default_hours > 0 ? o.default_hours : 1 };
}

const USAGE = "usage: schedule.ts plan [--edges FILE] [--spills DIR] [--rows FILE] [--all] [--json OUT]\n";

export function main(argv: string[], gh: Gh = ghCli, io: Io = realIo): number {
  const [verb, ...rest] = argv;
  if (verb !== "plan") { io.err(USAGE); return 2; }
  let edgesPath = EDGES, all = false, json: string | null = null, rowsPath: string | null = null, spills: string | null = null;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (a === "--all") all = true;
    else if (a === "--edges" && i + 1 < rest.length) edgesPath = rest[++i]!;
    else if (a === "--json" && i + 1 < rest.length) json = rest[++i]!;
    else if (a === "--rows" && i + 1 < rest.length) rowsPath = rest[++i]!;
    else if (a === "--spills" && i + 1 < rest.length) spills = rest[++i]!;
    else { io.err(USAGE); return 2; }
  }
  let edges;
  try { edges = loadEdges(edgesPath, spills); } catch (e) { io.err(`schedule.ts: ${edgesPath}: ${(e as Error).message}\n`); return 1; }
  let rows: PlanRow[], defaultHours: number;
  if (rowsPath !== null) {
    try { ({ rows, defaultHours } = readRows(readFileSync(rowsPath, "utf8"))); } catch (e) { io.err(`schedule.ts: ${rowsPath}: ${(e as Error).message}\n`); return 1; }
  } else {
    const proj = project(gh);
    rows = scheduled(gh, proj);
    defaultHours = proj.actuals?.median[0] || 1;
  }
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

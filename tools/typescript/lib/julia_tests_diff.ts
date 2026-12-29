/**
 * Before and after for `julia_tests.ts` (#2924): what an extractor change does to the programs, and what
 * it (or a Verne change) does to the verdicts, by test file, without running the old tool from a copy.
 *
 * - An **extract** is a directory `julia_tests.ts extract --out DIR` writes: `index.tsv`, a row a test
 *   (`id`, the program's hash or `-` for a test not extracted, the reason it wasn't), and the programs
 *   beside it. `diffExtracts` compares two by id: the programs added, removed, written otherwise (their
 *   hash) and kept, and the tests newly extracted or newly skipped.
 * - A **report** is `report.tsv` (`run --report OUT` writes one elsewhere): a row a program, `id verdict
 *   hash detail`. `diffReports` compares two: each verdict's count per file before and after, the moves
 *   between verdicts (`refused → agree`), and the refusal blockers whose counts changed (`blockerOf`).
 *
 * Files are the part of an id before its first `:`. Every table is sorted, most changed first, so a
 * before/after of the same thing prints nothing but its totals.
 */
import { byCodePoint } from "./toolkit.ts";
import { blockerOf } from "./julia_tests_coverage.ts";

/** A row of an extract's `index.tsv`: a test, its program's hash (`-` when it wasn't extracted), why not. */
export interface IndexRow {
  id: string;
  hash: string;
  skip: string;
}

/** A row of a report: `id verdict hash detail`. */
export interface ReportRow {
  id: string;
  verdict: string;
  hash: string;
  detail: string;
}

const fileOf = (id: string) => id.split(":")[0] ?? "";

/** `index.tsv`'s text, as `formatIndex` writes it. */
export function formatIndex(rows: IndexRow[]): string {
  return rows.map((r) => `${r.id}\t${r.hash}\t${r.skip}\n`).join("");
}

export function parseIndex(text: string): IndexRow[] {
  return text
    .split("\n")
    .filter((l) => l !== "")
    .map((l) => {
      const [id = "", hash = "-", skip = ""] = l.split("\t");
      return { id, hash, skip };
    });
}

export function parseReport(text: string): ReportRow[] {
  return text
    .split("\n")
    .filter((l) => l !== "")
    .map((l) => {
      const [id = "", verdict = "", hash = "", ...detail] = l.split("\t");
      return { id, verdict, hash, detail: detail.join("\t") };
    });
}

// ---- extracts

/** One file's programs before and after, and what changed. */
export interface ExtractRow {
  file: string;
  before: number;
  after: number;
  added: number;
  removed: number;
  changed: number;
  same: number;
  /** Tests not extracted after that were (`skipped`), and the reverse (`unskipped`). */
  skipped: number;
  unskipped: number;
}

export interface ExtractDiff {
  rows: ExtractRow[];
  total: ExtractRow;
  /** The ids of each change, sorted: `added`, `removed`, `changed`, `skipped`, `unskipped`. */
  ids: Map<string, string[]>;
}

const emptyExtract = (file: string): ExtractRow => ({ file, before: 0, after: 0, added: 0, removed: 0, changed: 0, same: 0, skipped: 0, unskipped: 0 });

/**
 * Two extracts compared by id. A test in one and not the other counts as added or removed only if it has
 * a program; one extracted in one and skipped in the other is `skipped` or `unskipped` (and not counted
 * as added or removed too).
 */
export function diffExtracts(a: IndexRow[], b: IndexRow[]): ExtractDiff {
  const before = new Map(a.map((r) => [r.id, r]));
  const after = new Map(b.map((r) => [r.id, r]));
  const rows = new Map<string, ExtractRow>();
  const ids = new Map<string, string[]>(["added", "removed", "changed", "skipped", "unskipped"].map((k) => [k, []]));
  const row = (id: string) => {
    const f = fileOf(id);
    const r = rows.get(f) ?? emptyExtract(f);
    rows.set(f, r);
    return r;
  };
  const note = (k: keyof ExtractRow & string, id: string) => {
    (row(id)[k] as number)++;
    ids.get(k)?.push(id);
  };
  for (const id of [...new Set([...before.keys(), ...after.keys()])].sort(byCodePoint)) {
    const x = before.get(id);
    const y = after.get(id);
    const had = x !== undefined && x.hash !== "-";
    const has = y !== undefined && y.hash !== "-";
    if (had) row(id).before++;
    if (has) row(id).after++;
    if (had && has) {
      if (x.hash === y.hash) row(id).same++;
      else note("changed", id);
    } else if (had) note(y === undefined ? "removed" : "skipped", id);
    else if (has) note(x === undefined ? "added" : "unskipped", id);
  }
  const total = emptyExtract("total");
  for (const r of rows.values())
    for (const k of ["before", "after", "added", "removed", "changed", "same", "skipped", "unskipped"] as const) total[k] += r[k];
  const moved = (r: ExtractRow) => r.added + r.removed + r.changed + r.skipped + r.unskipped;
  return {
    rows: [...rows.values()].filter((r) => moved(r) > 0).sort((p, q) => moved(q) - moved(p) || byCodePoint(p.file, q.file)),
    total,
    ids,
  };
}

/** The table of an extract diff: a file a row (only those that changed), then the totals; with `withIds`, each change's ids. */
export function formatExtractDiff(d: ExtractDiff, withIds = false): string {
  const head = "file\tbefore\tafter\tadded\tremoved\tchanged\tsame\tskipped\tunskipped";
  const line = (r: ExtractRow) => [r.file, r.before, r.after, r.added, r.removed, r.changed, r.same, r.skipped, r.unskipped].join("\t");
  const out = [head, ...d.rows.map(line), line(d.total)];
  if (withIds)
    for (const [k, xs] of d.ids) if (xs.length > 0) out.push("", `${k}:`, ...xs.map((x) => `  ${x}`));
  return `${out.join("\n")}\n`;
}

// ---- reports

/** The verdicts, in the order a report diff prints them; any other comes after, by name. */
export const VERDICT_ORDER = ["agree", "known", "differ", "refused", "julia_error", "no_throw", "timeout", "skipped"];

export interface ReportDiff {
  /** Per file that changed: each verdict's count, before and after. */
  files: { file: string; before: Map<string, number>; after: Map<string, number>; moved: number }[];
  before: Map<string, number>;
  after: Map<string, number>;
  /** `from → to` with its count, most first; a program in only one report moves from or to `(none)`. */
  moves: [string, number][];
  /** Refusal blockers whose counts changed: blocker, before, after; the largest change first. */
  blockers: [string, number, number][];
  /** The ids of each move, by `from → to`. */
  ids: Map<string, string[]>;
}

const bump = (m: Map<string, number>, k: string, n = 1) => m.set(k, (m.get(k) ?? 0) + n);

/**
 * The rows of each report whose test file the other report has too: a before and after of runs over
 * different files (a partial run against a full one) compared on what both ran.
 */
export function onCommonFiles<R extends { id: string }>(a: R[], b: R[]): [R[], R[]] {
  const files = (rs: R[]) => new Set(rs.map((r) => fileOf(r.id)));
  const [fa, fb] = [files(a), files(b)];
  return [a.filter((r) => fb.has(fileOf(r.id))), b.filter((r) => fa.has(fileOf(r.id)))];
}

/** Two reports compared by program. A program whose verdict and blocker didn't change is not a move. */
export function diffReports(a: ReportRow[], b: ReportRow[]): ReportDiff {
  const before = new Map(a.map((r) => [r.id, r]));
  const after = new Map(b.map((r) => [r.id, r]));
  const perFile = new Map<string, { before: Map<string, number>; after: Map<string, number>; moved: number }>();
  const totals = { before: new Map<string, number>(), after: new Map<string, number>() };
  const moves = new Map<string, number>();
  const ids = new Map<string, string[]>();
  const blocked = { before: new Map<string, number>(), after: new Map<string, number>() };
  for (const id of [...new Set([...before.keys(), ...after.keys()])].sort(byCodePoint)) {
    const f = fileOf(id);
    const e = perFile.get(f) ?? { before: new Map(), after: new Map(), moved: 0 };
    perFile.set(f, e);
    const x = before.get(id);
    const y = after.get(id);
    if (x !== undefined) {
      bump(e.before, x.verdict);
      bump(totals.before, x.verdict);
      if (x.verdict === "refused") bump(blocked.before, blockerOf(x.detail));
    }
    if (y !== undefined) {
      bump(e.after, y.verdict);
      bump(totals.after, y.verdict);
      if (y.verdict === "refused") bump(blocked.after, blockerOf(y.detail));
    }
    const from = x?.verdict ?? "(none)";
    const to = y?.verdict ?? "(none)";
    if (from !== to) {
      e.moved++;
      const k = `${from} → ${to}`;
      bump(moves, k);
      ids.set(k, [...(ids.get(k) ?? []), id]);
    }
  }
  const blockers = [...new Set([...blocked.before.keys(), ...blocked.after.keys()])]
    .map((k) => [k, blocked.before.get(k) ?? 0, blocked.after.get(k) ?? 0] as [string, number, number])
    .filter(([, p, q]) => p !== q)
    .sort((p, q) => Math.abs(q[2] - q[1]) - Math.abs(p[2] - p[1]) || byCodePoint(p[0], q[0]));
  return {
    files: [...perFile]
      .map(([file, v]) => ({ file, ...v }))
      .filter((v) => v.moved > 0)
      .sort((p, q) => q.moved - p.moved || byCodePoint(p.file, q.file)),
    ...totals,
    moves: [...moves].sort((p, q) => q[1] - p[1] || byCodePoint(p[0], q[0])),
    blockers,
    ids,
  };
}

/** The verdicts that appear in `maps`, in `VERDICT_ORDER`, then any other by name. */
function verdictsIn(...maps: Map<string, number>[]): string[] {
  const seen = new Set(maps.flatMap((m) => [...m.keys()]));
  const rank = (v: string) => {
    const i = VERDICT_ORDER.indexOf(v);
    return i < 0 ? VERDICT_ORDER.length : i;
  };
  return [...seen].sort((p, q) => rank(p) - rank(q) || byCodePoint(p, q));
}

/**
 * The text of a report diff: each verdict's totals (`refused 3442 → 3001 (-441)`), the moves, the
 * blockers that changed (the first `top`), and the files that changed, a verdict a column written
 * `BEFORE→AFTER` (`-` where it didn't change); with `withIds`, each move's programs.
 */
export function formatReportDiff(d: ReportDiff, top = 40, withIds = false): string {
  const delta = (p: number, q: number) => (q === p ? "" : ` (${q > p ? "+" : ""}${q - p})`);
  const vs = verdictsIn(d.before, d.after);
  const out = ["verdict\tbefore → after"];
  for (const v of vs) out.push(`${v}\t${d.before.get(v) ?? 0} → ${d.after.get(v) ?? 0}${delta(d.before.get(v) ?? 0, d.after.get(v) ?? 0)}`);
  if (d.moves.length > 0) out.push("", "moves:", ...d.moves.map(([k, n]) => `  ${n}\t${k}`));
  if (d.blockers.length > 0) {
    out.push("", "refused, blockers that changed (before → after):");
    out.push(...d.blockers.slice(0, top).map(([b, p, q]) => `  ${p} → ${q}${delta(p, q)}\t${b}`));
    if (d.blockers.length > top) out.push(`  (${d.blockers.length - top} more)`);
  }
  if (d.files.length > 0) {
    const fvs = verdictsIn(...d.files.flatMap((f) => [f.before, f.after]));
    out.push("", ["file", "moved", ...fvs].join("\t"));
    for (const f of d.files) {
      const cell = (v: string) => {
        const p = f.before.get(v) ?? 0;
        const q = f.after.get(v) ?? 0;
        return p === q ? "-" : `${p}→${q}`;
      };
      out.push([f.file, f.moved, ...fvs.map(cell)].join("\t"));
    }
  }
  if (withIds) for (const [k, xs] of [...d.ids].sort((p, q) => byCodePoint(p[0], q[0]))) out.push("", `${k}:`, ...xs.map((x) => `  ${x}`));
  return `${out.join("\n")}\n`;
}

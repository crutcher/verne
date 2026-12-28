/**
 * Julia's own tests on the coverage map (#2862): how a run of the julia_tests corpus (#2551) fared, per
 * test file and per area of Julia's code it tests, for `src/trajectory.ts --tests` to set beside the
 * statements of that area that lower (#2541).
 *
 * The area a test file tests comes from a table, `tests/conformance/julia_tests/areas.tsv` (`parseAreas`):
 * the first row whose pattern matches the file's path names the coverage map's root (`base`, `stdlib`),
 * its group (a `base/` folder, as `base/strings/`, or a stdlib package's name) and, where there is one,
 * the file of Julia's code it tests (`base/int.jl`). A pattern is a path in which `*` stands for any text
 * inside one path segment; `$1`, `$2` in the group and file are what the pattern's `*`s matched, in order.
 *
 * `coverageOf` is pure: the last run's report rows, the expected-pass set, the known differences, and how
 * to name a refusal's issues in, the export out, sorted, so that the same run gives the same bytes.
 */
import { byCodePoint } from "./toolkit.ts";
import { type DevNote, devBlockerOf, stopNameOf } from "./verne_dev.ts";

/** A row of `areas.tsv`. */
export interface AreaRule {
  pattern: string;
  root: string;
  group: string;
  /** The file of Julia's code it tests, or null (`-`): none in particular. */
  file: string | null;
  /** The pattern as a regular expression, its `*`s as groups. */
  re: RegExp;
}

/** Where a test file belongs on the coverage map. */
export interface Area {
  root: string;
  group: string;
  file: string | null;
}

/**
 * `areas.tsv`: `PATTERN<TAB>ROOT<TAB>GROUP<TAB>FILE` a line, `#` lines and blank lines are comments. A
 * malformed row, a `$N` past the pattern's `*`s, or a pattern given twice is an error, thrown with its line.
 */
export function parseAreas(text: string): AreaRule[] {
  const out: AreaRule[] = [];
  const seen = new Set<string>();
  text.split("\n").forEach((line, i) => {
    if (line.trim() === "" || line.startsWith("#")) return;
    const cols = line.split("\t");
    const where = `areas.tsv:${i + 1}`;
    if (cols.length !== 4 || cols.some((c) => c.trim() === "")) throw new Error(`${where}: want PATTERN<TAB>ROOT<TAB>GROUP<TAB>FILE (FILE \`-\` for none)`);
    const [pattern = "", root = "", group = "", file = ""] = cols.map((c) => c.trim());
    if (seen.has(pattern)) throw new Error(`${where}: ${pattern} is given twice`);
    seen.add(pattern);
    const stars = pattern.split("*").length - 1;
    for (const ref of `${group} ${file}`.matchAll(/\$(\d+)/g)) {
      if (Number(ref[1]) < 1 || Number(ref[1]) > stars) throw new Error(`${where}: $${ref[1]} but ${pattern} has ${stars} \`*\``);
    }
    const re = new RegExp(`^${pattern.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("([^/]*)")}$`);
    out.push({ pattern, root, group, file: file === "-" ? null : file, re });
  });
  return out;
}

/**
 * The area `path` (a test file, `test/strings/basic.jl`) tests: the first rule that matches, its `$N`s
 * filled. `exists` says whether a file of Julia's code is there; a rule's file that isn't is null. No rule
 * matching is null.
 */
export function areaOf(rules: AreaRule[], path: string, exists: (file: string) => boolean = () => true): Area | null {
  for (const r of rules) {
    const m = r.re.exec(path);
    if (!m) continue;
    const fill = (s: string) => s.replace(/\$(\d+)/g, (_, n: string) => m[Number(n)] ?? "");
    const file = r.file === null ? null : fill(r.file);
    return { root: r.root, group: fill(r.group), file: file !== null && exists(file) ? file : null };
  }
  return null;
}

/** A report row, as `julia_tests.ts run` writes `build/julia_tests/report.tsv`. */
export interface ReportRow {
  id: string;
  verdict: string;
  detail: string;
}

/**
 * The counts the export gives a test file, an area and the totals. `tests` is every test the extractor
 * found; `extracted` those it wrote a program for (the rest are `skipped`); then each verdict of the run
 * (`julia_error` and `no_throw` are the extractor's failures, which test nothing of Verne); and `passing`,
 * how many of them are in the expected-pass set, `passing.txt`.
 */
export const COUNTS = ["tests", "extracted", "agree", "passing", "known", "differ", "timeout", "refused", "julia_error", "no_throw", "skipped"] as const;
export type Counts = Record<(typeof COUNTS)[number], number>;
/** The verdicts of `julia_tests.ts`'s `Verdict`, each a count. */
export const VERDICTS = ["agree", "known", "differ", "timeout", "refused", "julia_error", "no_throw", "skipped"] as const;

const zero = (): Counts => Object.fromEntries(COUNTS.map((c) => [c, 0])) as Counts;

const add = (into: Counts, from: Counts) => {
  for (const c of COUNTS) into[c] += from[c];
};

/** A blocker of refused programs: what Verne named, how many programs it stopped, and the issues that lift it. */
export interface Blocker {
  blocker: string;
  programs: number;
  issues: string;
}

/**
 * The modules a program's `using` and `import` statements load, each `KEYWORD PATH` (`using Random`,
 * `import Base.Ryu`, `using .Mod`), a statement continued over lines (`import Base: a,` and its next
 * line) read whole: `import Base: a, b` loads `Base`, `using A, B as C` loads `A` and `B`.
 */
export function loads(program: string): string[] {
  const out = new Set<string>();
  const lines = program.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(using|import)\s+(.*)$/.exec(lines[i] ?? "");
    if (m === null) continue;
    let rest = (m[2] ?? "").replace(/#.*$/, "");
    while (/[,:]\s*$/.test(rest) && i + 1 < lines.length) rest += ` ${(lines[++i] ?? "").replace(/#.*$/, "").trim()}`;
    const colon = /(?<!\.):/.exec(rest);
    const paths = colon !== null ? [rest.slice(0, colon.index)] : rest.split(",");
    for (const p of paths) {
      const path = (p.trim().split(/\s+as\s+/)[0] ?? "").trim().replace(/\.:.*$/, "");
      if (/^\.*\w+(\.\w+)*$/.test(path)) out.add(`${m[1]} ${path}`);
    }
  }
  return [...out];
}

/** A load's blocker: `load:` and the module's path (`load:Random`, `load:Base.Ryu`), or `load:.` for any of the program's own modules. */
export const loadBlocker = (load: string) => {
  const path = load.split(" ")[1] ?? "";
  return `load:${path.startsWith(".") ? "." : path}`;
};

/** The most blockers kept for a file or an area. */
export const TOP_BLOCKERS = 3;

/**
 * A refused program's blocker, from its detail: its refusal code (`R3001`, #2544), or what Verne named
 * without a code (`lacks include` is `name:include`, as `blockers.tsv` and `rank` name it), or for a
 * refusal with neither, what Verne's development mode named (`at:STATEMENT` or `exception:SHOW`, #2879;
 * `lib/verne_dev.ts`), a `using` or `import` statement as the first module it loads (`load:Dates`,
 * `load:Base.Ryu`; `loadBlocker`); any other text as written, cut at 80 characters.
 */
export function blockerOf(detail: string): string {
  const code = /\[R(\d+)\]/.exec(detail);
  if (code) return `R${code[1]}`;
  const lack = /^lacks (\S+)$/.exec(detail);
  if (lack) return `name:${lack[1]}`;
  const dev = devBlockerOf(detail);
  // A `using` or `import` refused is the module it loads, as `rank` and `blockers.tsv` name it (`at:using
  // Dates` is `load:Dates`), so that its row's issues come with it.
  const load = dev !== null && /^at:(?:using|import)\s/.test(dev) ? loads(dev.slice(3))[0] : undefined;
  if (load !== undefined) return loadBlocker(load);
  if (dev !== null) return dev;
  const text = detail.trim() === "" || detail.trim() === "(unnamed)" ? "(no refusal code)" : detail.trim();
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

/** Blockers counted, most first, then by name; the first `top`. */
function topBlockers(counts: Map<string, number>, issues: (b: string) => string, label: (b: string) => string, top = TOP_BLOCKERS): Blocker[] {
  return [...counts]
    .sort((a, b) => b[1] - a[1] || byCodePoint(a[0], b[0]))
    .slice(0, top)
    .map(([blocker, programs]) => ({ blocker: label(blocker), programs, issues: issues(blocker) }));
}

export interface FileRow extends Area {
  test: string;
  counts: Counts;
  blockers: Blocker[];
}

export interface AreaRow {
  root: string;
  group: string;
  /** The test files it holds. */
  files: number;
  counts: Counts;
  blockers: Blocker[];
}

/** What was measured: by which Verne and Julia, when. */
export interface Measured {
  measured: string;
  verne: string;
  julia: string;
  julia_commit: string;
}

export interface TestsCoverage extends Measured {
  counts: readonly string[];
  totals: Counts;
  /** Per root: its counts. */
  roots: Record<string, Counts>;
  areas: AreaRow[];
  files: FileRow[];
  /** Test files no rule of `areas.tsv` places: on no area, in the totals. */
  unmapped: string[];
  /** How far `using PKG` gets through each stdlib package (`stdlib_reach.ts`, #3236 layer 3), when the
   * presubmit measured it. */
  stdlib_reach?: ReachRow[];
}

/** A stdlib package's reach (#3210): the statements of its module body that ran before the first stop, of
 * `total`; and the stop, its refusal code or exception or error (`stop`), at its place (`at`, `FILE:LINE`),
 * on the statement there (`statement`). A package that loads has no stop. */
export interface ReachRow {
  pkg: string;
  ran: number;
  total: number;
  stop?: string;
  at?: string;
  statement?: string;
}

/** `stdlib_reach.ts --json`'s rows, as the export keeps them, by package. */
export function reachOf(rows: { pkg: string; ran: number; total: number; stopped?: unknown; note?: DevNote; error?: string }[]): ReachRow[] {
  return rows.map((r) => {
    const out: ReachRow = { pkg: r.pkg, ran: r.ran, total: r.total };
    if (r.ran === r.total && r.stopped === undefined) return out;
    const stop = stopNameOf(r.note, r.error);
    if (stop) out.stop = stop;
    if (r.note?.at !== undefined) out.at = r.note.at;
    if (r.note?.statement !== undefined) out.statement = r.note.statement.trim().slice(0, 120);
    return out;
  }).sort((a, b) => (a.pkg < b.pkg ? -1 : a.pkg > b.pkg ? 1 : 0));
}

/**
 * The export (#2862): each test file of the report, its area, its counts and top blockers; each area
 * (root and group) summed over its files; the totals, per root and in all. `report` is the last run's
 * rows; a row's id is `PATH:LINE` (its test file is the part before the last `:`). `passing` is the
 * expected-pass set's ids; `issues` names the issues of a blocker (`R3001`, `name:big`), and `label` what
 * the export calls it (`R3001 eval.params.type_var`, its registry name beside its code).
 */
export function coverageOf(
  report: ReportRow[],
  passing: Set<string>,
  rules: AreaRule[],
  issues: (blocker: string) => string,
  measured: Measured,
  exists: (file: string) => boolean = () => true,
  label: (blocker: string) => string = (b) => b,
): TestsCoverage {
  const byTest = new Map<string, { counts: Counts; blocked: Map<string, number> }>();
  for (const r of report) {
    const test = r.id.slice(0, r.id.lastIndexOf(":"));
    const at = byTest.get(test) ?? { counts: zero(), blocked: new Map<string, number>() };
    byTest.set(test, at);
    at.counts.tests++;
    if (r.verdict !== "skipped") at.counts.extracted++;
    if (!(VERDICTS as readonly string[]).includes(r.verdict)) throw new Error(`report.tsv: ${r.id}: verdict \`${r.verdict}\` is none of julia_tests.ts's`);
    at.counts[r.verdict as (typeof VERDICTS)[number]]++;
    if (passing.has(r.id)) at.counts.passing++;
    if (r.verdict === "refused") {
      const b = blockerOf(r.detail);
      at.blocked.set(b, (at.blocked.get(b) ?? 0) + 1);
    }
  }
  const files: FileRow[] = [];
  const unmapped: string[] = [];
  const areas = new Map<string, { row: AreaRow; blocked: Map<string, number> }>();
  const totals = zero();
  const roots: Record<string, Counts> = {};
  for (const test of [...byTest.keys()].sort(byCodePoint)) {
    const { counts, blocked } = byTest.get(test) as { counts: Counts; blocked: Map<string, number> };
    add(totals, counts);
    const area = areaOf(rules, test, exists);
    if (area === null) {
      unmapped.push(test);
      continue;
    }
    files.push({ test, ...area, counts, blockers: topBlockers(blocked, issues, label) });
    roots[area.root] ??= zero();
    add(roots[area.root] as Counts, counts);
    const key = `${area.root}\0${area.group}`;
    const a = areas.get(key) ?? { row: { root: area.root, group: area.group, files: 0, counts: zero(), blockers: [] }, blocked: new Map<string, number>() };
    areas.set(key, a);
    a.row.files++;
    add(a.row.counts, counts);
    for (const [b, n] of blocked) a.blocked.set(b, (a.blocked.get(b) ?? 0) + n);
  }
  const areaRows = [...areas.values()]
    .map(({ row, blocked }) => ({ ...row, blockers: topBlockers(blocked, issues, label) }))
    .sort((a, b) => byCodePoint(a.root, b.root) || byCodePoint(a.group, b.group));
  const sortedRoots = Object.fromEntries(Object.keys(roots).sort(byCodePoint).map((k) => [k, roots[k] as Counts]));
  return { ...measured, counts: COUNTS, totals, roots: sortedRoots, areas: areaRows, files, unmapped };
}

/** The export as written: JSON, two-space indented, a file row a line, ending in a newline. */
export function formatCoverage(c: TestsCoverage): string {
  const rows = (xs: unknown[]) => (xs.length === 0 ? "[]" : `[\n    ${xs.map((x) => JSON.stringify(x)).join(",\n    ")}\n  ]`);
  const { files, areas, unmapped, stdlib_reach, ...head } = c;
  const lines = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  lines.push(`  "areas": ${rows(areas)}`, `  "files": ${rows(files)}`, `  "unmapped": ${JSON.stringify(unmapped)}`);
  if (stdlib_reach !== undefined) lines.push(`  "stdlib_reach": ${rows(stdlib_reach)}`);
  return `{\n${lines.join(",\n")}\n}\n`;
}

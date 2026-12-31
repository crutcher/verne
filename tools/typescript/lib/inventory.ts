/**
 * The inventory of Julia's own code (#1992, #2541; ported from `tools/python/inventory.py`, #829): how
 * much of the reference Julia's `base/` and `stdlib/` lowers through Verne, statement by statement, and
 * which gaps stop the rest. Its pages are docs/design/base-inventory.md and docs/design/stdlib-inventory.md,
 * which say what the numbers mean.
 *
 * This module reads a measured root (`build/inventory/ROOT/`: `stmts.tsv`, `results.tsv`, `parse.tsv`,
 * `meta.json`) and makes from it the page's tables (`markdown`) and the trajectory console's coverage
 * export (`coverage`, `dumpCoverage`). It also reads the drivers' answers (`outcome`) and stdlib's pins
 * (`parseVersion`), which the measurement and the sources use.
 *
 * Its output is the Python tool's, byte for byte: the same orders (Python's stable sorts, `Counter`'s
 * `most_common`, insertion-ordered dicts), the same number formats (`pyFixed`, `pyThousands`) and the
 * same `repr`s and JSON (`lib/pyrepr.ts`).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pyDict, pyDumps, pyFixed, pyThousands, pyValue, tuple, type PyValue } from "./pyrepr.ts";
import { byCodePoint, ROOT, SPACE, splitLines } from "./toolkit.ts";

export const BUILD = join(ROOT, "build/inventory");
export const COVERAGE = join(ROOT, "docs/design/inventory-coverage.json");
/** The roots: Base, the stdlib, and the corpus's packages outside Julia's tree (#4082, pinned by
 * tests/conformance/corpus/packages.tsv). */
export const ROOTS = ["base", "stdlib", "packages"] as const;
export type Root = (typeof ROOTS)[number];
/** The module word `ir` lowers a root's statements in (#2449); none is `Main`. */
export const MODULE: Record<Root, string | null> = { base: "base", stdlib: null, packages: null };

export const ANNOT = new Set([
  "@inline", "@noinline", "@inbounds", "@boundscheck", "@propagate_inbounds", "@nospecialize", "@specialize",
  "@assume_effects", "@constprop", "@noinfer", "@nospecializeinfer", "@inline_meta", "@pure", "@nexprs_meta",
]);

/**
 * Every gap, in the order of the issue that would lift it, with that issue ("(survey)": a needs-survey
 * issue, which files the tasks for its area). The inventory's own issues are #2076 up.
 */
export const ISSUES: Record<string, string> = {
  "constructors with parameters (`T{S}(x) = …`)": "#1237",
  "`primitive type`": "#1445",
  "quoted code (`:(…)`, `quote`)": "#1447",
  "`@eval` (code generation)": "#1447",
  "other method names": "#1447",
  "other macro calls": "#1448",
  "macro definitions": "#1448",
  "string macros (`r\"…\"`, `big\"…\"`, …)": "#1448",
  "methods with `where` (static parameters)": "#1519",
  "`Float32` and `Float16` literals": "#1523",
  "closures that capture variables": "#1658",
  "`do` blocks": "#1660",
  "inner constructors": "#1700",
  "parametric types (`struct S{T}`, `abstract type A{T}`)": "#1702",
  "keyword methods": "#1851",
  "`const` globals": "#1867",
  "comprehensions and generators": "#1996 (survey)",
  "array literals": "#1996 (survey)",
  "`using`, `import`, `export`, `public`": "#1998 (survey)",
  "modules": "#1998 (survey)",
  "named tuples": "#2044",
  "a Vararg of a curly in a signature (`f(xs::Union{…}...)`)": "#1048",
  "docstrings": "#2076",
  "annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …)": "#2077",
  "unnamed parameters (`::Type{T}`)": "#2078",
  "destructuring parameters (`f((a, b)) = …`)": "#2079",
  "type assertions and typed declarations (`x::T`)": "#2080",
  "calls through a module path (`Base.f(x)`)": "#2081",
  "qualified types in a signature (`x::Base.T`)": "#2081",
  "methods of another module's function (`Base.f(x) = …`)": "#2082",
  "foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`)": "#2083",
  "splatting in calls (`f(xs...)`)": "#2084",
  "return types (`f(x)::T`)": "#2085",
  "calls of a computed callee (`typeof(x)(…)`)": "#2086",
  "callable objects (`(f::F)(x) = …`)": "#2086",
  "parametric types in a signature (`x::Vector{T}`)": "#2088",
  "computed types in a signature (`x::typeof(f)`)": "#2088",
  "calls of a parametric type (`Vector{T}(…)`)": "#2089",
  "indexed assignment (`a[i] = x`)": "#2090",
  "`try`": "#2091",
  "`@generated` functions": "#2092",
  "broadcast calls and assignments (`f.(x)`, `x .= y`)": "#2093",
  "bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`)": "#2450",
  "supertype tests (`a >: T`)": "#2521",
  unclassified: "—",
};

/**
 * A gap's refusal code, once lowering names its refusals (#2544's `tests/refusals/registry.tsv`, `not
 * supported by verne yet [RN]`; it covers eval's and the runtime's refusals first, lowering's later).
 * The coverage export carries a gap's code beside its issue, and the console shows it; until then this
 * is empty, and a file's blockers come from the detectors alone.
 */
export const CODES: Record<string, string> = {};

/**
 * Gaps whose forms lower now: no statement the measurement stops holds one of them alone, and many that
 * lower hold one (`analyze`'s lifted check prints both counts for every gap). A lifted gap is no longer
 * charged to the statements that hold it; what else stops them is. Decided on 2026-12-26 (#2089); the
 * last three at 7087fd688 (#2678), by the same check over Base, and by how many statements each would
 * leave unclassified (4 in all: `@nospecialize` beside an unnamed parameter or in an inner constructor,
 * and a `const` over a `do` block). `x::T` (#2080; 2 alone, 530 lower), indexed assignment (#2090; 1,
 * 197) and computed types in a signature (#2088; 2, 141) pass the first test but not the second: 6, 1
 * and 20 more statements, from `const` fields, typed `for` variables, `@inbounds a[i] = x` and
 * `::typeof(f)` unnamed.
 */
export const LIFTED = new Set([
  "calls of a parametric type (`Vector{T}(…)`)", // #1659's computed callees (#2089)
  "calls of a computed callee (`typeof(x)(…)`)", // #1659
  "unnamed parameters (`::Type{T}`)", // #2078
  "calls through a module path (`Base.f(x)`)", // #2351's `Base.f(args…)`
  "callable objects (`(f::F)(x) = …`)", // #1850
  "inner constructors", // #1700
  "`do` blocks", // #1660
  "annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …)", // #2077: 0 alone, 1,411 lower
  "`const` globals", // #1867: 0 alone, 696 lower
  "return types (`f(x)::T`)", // #2085: 0 alone, 76 lower
]);

export const FOREIGN = new Set(["call:ccall", "call:cglobal", "call:llvmcall"]);

const USING = "`using`, `import`, `export`, `public`";
const PSIG = "parametric types in a signature (`x::Vector{T}`)";
const QSIG = "qualified types in a signature (`x::Base.T`)";
const WHERE = "methods with `where` (static parameters)";
const CSIG = "computed types in a signature (`x::typeof(f)`)";
const BCAST = "broadcast calls and assignments (`f.(x)`, `x .= y`)";
const COMP = "comprehensions and generators";
const ARRAY = "array literals";
const QUOTE = "quoted code (`:(…)`, `quote`)";
const PTYPE = "parametric types (`struct S{T}`, `abstract type A{T}`)";
const TYPED = "type assertions and typed declarations (`x::T`)";
const FFI = "foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`)";
const FLOAT = "`Float32` and `Float16` literals";
const BOUNDED = "bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`)";

/** Each feature token's gap, but a macro call's (`gapOf`). */
export const TABLE: Record<string, string> = {
  "head:module": "modules",
  "head:const": "`const` globals",
  "head:using": USING, "head:import": USING, "head:export": USING, "head:public": USING,
  "head:macro": "macro definitions",
  "sig:where": WHERE,
  "sig:ptype-curly": PSIG, "field:ptype-curly": PSIG,
  "sig:ptype-dot": QSIG, "field:ptype-dot": QSIG,
  "sig:ptype-where": WHERE,
  "sig:ptype-other": CSIG, "field:ptype-other": CSIG,
  "sig:anon": "unnamed parameters (`::Type{T}`)",
  "sig:kw": "keyword methods",
  "sig:rettype": "return types (`f(x)::T`)",
  "sig:dotted": "methods of another module's function (`Base.f(x) = …`)",
  "sig:callable": "callable objects (`(f::F)(x) = …`)",
  "sig:curly": "constructors with parameters (`T{S}(x) = …`)",
  "sig:pattern": "destructuring parameters (`f((a, b)) = …`)",
  "sig:vararg-curly": "a Vararg of a curly in a signature (`f(xs::Union{…}...)`)",
  "sig:other": "other method names",
  "dot:path": "calls through a module path (`Base.f(x)`)",
  "dot:call": BCAST, "head:.=": BCAST,
  "head:try": "`try`",
  "head:do": "`do` blocks",
  "head:comprehension": COMP, "head:generator": COMP, "head:typed_comprehension": COMP,
  "head:vect": ARRAY, "head:hcat": ARRAY, "head:vcat": ARRAY, "head:typed_vcat": ARRAY, "head:typed_hcat": ARRAY,
  "head:ncat": ARRAY, "head:typed_ncat": ARRAY, "head:row": ARRAY, "head:nrow": ARRAY,
  "head:quote": QUOTE, "head:$": QUOTE,
  "struct:param": PTYPE, "abstract:param": PTYPE,
  "struct:inner": "inner constructors",
  "head:primitive": "`primitive type`",
  "head:::": TYPED, "decl:typed": TYPED, "assign:typed": TYPED,
  "call:ccall": FFI, "call:cglobal": FFI, "call:llvmcall": FFI,
  "lit:Float32": FLOAT, "lit:Float16": FLOAT,
  "head:'": "adjoint (`x'`)",
  "head:...": "splatting in calls (`f(xs...)`)",
  "alias:param": PTYPE,
  "head:named_tuple": "named tuples",
  "closure:capture": "closures that capture variables",
  "assign:index": "indexed assignment (`a[i] = x`)",
  "call:curly": "calls of a parametric type (`Vector{T}(…)`)",
  "call:computed": "calls of a computed callee (`typeof(x)(…)`)",
  "head:>:": "supertype tests (`a >: T`)",
  "expr:curly-bound": BOUNDED, "expr:where": BOUNDED,
};

/** The gap a feature token belongs to, or null for a feature Verne lowers. */
export function gapOf(tok: string): string | null {
  const at = tok.indexOf(":");
  const kind = at < 0 ? tok : tok.slice(0, at);
  const v = at < 0 ? "" : tok.slice(at + 1);
  if (kind === "macro") {
    if (v === "@doc") return "docstrings";
    if (ANNOT.has(v) || (v.startsWith("@_") && v.endsWith("_meta"))) return "annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …)";
    if (v === "@eval") return "`@eval` (code generation)";
    if (v === "@generated") return "`@generated` functions";
    if (v.endsWith("_str") || v.endsWith("_cmd")) return "string macros (`r\"…\"`, `big\"…\"`, …)";
    if (v === "@ccall") return FFI;
    return "other macro calls";
  }
  return Object.hasOwn(TABLE, tok) ? (TABLE[tok] ?? null) : null;
}

export const issueOf = (gap: string) => (Object.hasOwn(ISSUES, gap) ? (ISSUES[gap] ?? "none filed") : "none filed");

/** A statement's verdict. */
export interface Verdict {
  /** It lowers. */
  ok: boolean;
  /** What stops it, in reading order, lifted gaps left out. */
  gaps: string[];
  /** Every gap its forms hold, lifted ones too. */
  raw: string[];
}

/**
 * A statement's verdict from its forms and its outcome. A statement lowers when its outcome is `lowers`
 * and it holds no foreign call (lowered as a call of a global named `ccall`, not Julia's `foreigncall`,
 * #2083). A stopped one's gaps are its forms' gaps, lifted ones left out; with none, `unclassified` (or
 * `lowering error`, ...).
 */
export function classify(toks: string[], out: string): Verdict {
  const raw: string[] = [];
  for (const t of toks) {
    const g = gapOf(t);
    if (g && !raw.includes(g)) raw.push(g);
  }
  const ok = out === "lowers" && !toks.some((t) => FOREIGN.has(t));
  let gaps = ok ? [] : raw.filter((g) => !LIFTED.has(g));
  if (!ok && (out === "refused" || out === "refused-body") && gaps.length === 0) gaps = ["unclassified"];
  if (!ok && ["error", "timeout", "none", "bad-output"].includes(out) && gaps.length === 0) gaps = [`lowering ${out}`];
  return { ok, gaps, raw };
}

/** The group a measured file belongs to: a package's name (stdlib's or the corpus's), or a Base folder (`base/` for the files at its top). */
export function packageOf(f: string): string {
  const parts = f.split("/");
  if (parts[0] === "stdlib" || parts[0] === "packages") return parts[1] ?? "";
  return parts.length > 2 ? `${parts.slice(0, 2).join("/")}/` : `${parts[0]}/`;
}

/** A measured statement. */
export interface Row extends Verdict {
  f: string;
  mod: string;
  i: number;
  line: number;
  out: string;
  toks: string[];
  /** It is an `include(…)` call. */
  include: boolean;
}

/** A file's parse: its error count (-1: the driver timed out or gave no answer) and its first error. */
export type Parse = [number, string];

/** A root's parse rows; a file with none parsed clean (`[0, "-"]`, Python's defaultdict). */
export class Parses {
  readonly map = new Map<string, Parse>();
  get(f: string): Parse {
    return this.map.get(f) ?? [0, "-"];
  }
}

/** Python's `line.rstrip("\n").split("\t")` with exactly N fields, as its unpacking demands. */
function fields(line: string, n: number, file: string): string[] {
  const cols = line.replace(/\n+$/, "").split("\t");
  if (cols.length !== n) throw new Error(`${file}: a line with ${cols.length} fields, not ${n}: ${JSON.stringify(line)}`);
  return cols;
}

/** Python's `str.splitlines(True)` on lines ended by `\n`: each line with its end. */
const linesOf = (text: string) => splitLines(text);

/** The rows of a measured root: each statement's file, index, line, outcome and verdict, and its files' parses. */
export function load(d: string): { rows: Row[]; parse: Parses } {
  const feats = new Map<string, string[]>();
  for (const line of linesOf(readFileSync(join(d, "stmts.tsv"), "utf8"))) {
    const [f, , i, , , , fs] = fields(line, 7, "stmts.tsv");
    feats.set(`${f}\t${i}`, (fs ?? "").split(/\s+/).filter((t) => t !== ""));
  }
  const rows: Row[] = [];
  const texts = new Map<string, Buffer>();
  for (const line of linesOf(readFileSync(join(d, "results.tsv"), "utf8"))) {
    const [f = "", mod = "", i = "", ln = "", start = "", n = "", , out = ""] = fields(line, 8, "results.tsv");
    const toks = feats.get(`${f}\t${i}`);
    if (toks === undefined) throw new Error(`results.tsv: ${f} statement ${i} isn't in stmts.tsv`);
    const verdict = classify(toks, out);
    if (!texts.has(f)) texts.set(f, existsSync(join(d, f)) ? readFileSync(join(d, f)) : Buffer.alloc(0));
    const text = texts.get(f) ?? Buffer.alloc(0);
    const s = Number(start);
    const include = text.subarray(s, s + Number(n)).toString("latin1").startsWith("include(");
    rows.push({ f, mod, i: Number(i), line: Number(ln), out, ...verdict, toks, include });
  }
  const parse = new Parses();
  if (existsSync(join(d, "parse.tsv"))) {
    for (const line of linesOf(readFileSync(join(d, "parse.tsv"), "utf8"))) {
      const [f = "", n = "", first = ""] = fields(line, 3, "parse.tsv");
      parse.map.set(f, [Number(n), first]);
    }
  }
  return { rows, parse };
}

/** Python's `collections.Counter`: counts in first-seen order. */
export class Counter<K> extends Map<K, number> {
  constructor(keys: Iterable<K> = []) {
    super();
    for (const k of keys) this.add(k);
  }
  add(k: K) {
    this.set(k, (this.get(k) ?? 0) + 1);
  }
  of(k: K): number {
    return this.get(k) ?? 0;
  }
  /** `most_common()`: by count, most first, ties in first-seen order. */
  mostCommon(): [K, number][] {
    return [...this.entries()].sort((a, b) => b[1] - a[1]);
  }
}

/** A gap's row of "Every gap": the files and statements it stops, those it stops first, and its issue. */
export type GapRow = [gap: string, files: number, stmts: number, first: number, filesFirst: number, issue: string];
/** A step of the greedy lifting: the gap, the statements it frees, those that lower, the files that lower in full. */
export type Step = [step: number, gap: string, frees: number, lower: number, files: number];
/** A file's row: its statements, those that lower, and its first stop's line (null: none) and gap (or `loads`). */
export type FileRow = [file: string, stmts: number, lower: number, line: number | null, gap: string];
/** A package's or folder's row: its files, statements, those that lower, and the files that lower in full. */
export type PackageRow = [pkg: string, files: number, stmts: number, lower: number, full: number];

const setOf = (xs: string[]) => new Set(xs);
const subset = (xs: string[], s: Set<string>) => xs.every((x) => s.has(x));

/** The counts every table reads, over one root's rows. */
export class Analysis {
  readonly files: string[];
  readonly byFile = new Map<string, Row[]>();
  readonly stopped: Row[];
  readonly first: Counter<string>;
  readonly anyg: Counter<string>;
  readonly alone: Counter<string>;
  readonly fileany = new Map<string, Set<string>>();
  readonly fileStop = new Map<string, Row | null>();
  readonly stopfirst: Counter<string>;

  constructor(
    readonly rows: Row[],
    readonly parse: Parses,
  ) {
    this.files = [...setOf(rows.map((r) => r.f))].sort(byCodePoint);
    for (const r of rows) {
      const list = this.byFile.get(r.f) ?? [];
      list.push(r);
      this.byFile.set(r.f, list);
    }
    this.stopped = rows.filter((r) => !r.ok);
    this.first = new Counter(this.stopped.map(firstGap));
    this.anyg = new Counter(this.stopped.flatMap((r) => r.gaps));
    this.alone = new Counter(this.stopped.filter((r) => r.gaps.length === 1).map(firstGap));
    for (const r of this.stopped) {
      for (const g of r.gaps) {
        const s = this.fileany.get(g) ?? new Set();
        s.add(r.f);
        this.fileany.set(g, s);
      }
    }
    for (const f of this.files) {
      const s = this.rowsOf(f).filter((r) => !r.ok).sort((a, b) => a.i - b.i);
      this.fileStop.set(f, s[0] ?? null);
    }
    this.stopfirst = new Counter([...this.fileStop.values()].filter((s): s is Row => s !== null).map(firstGap));
  }

  rowsOf(f: string): Row[] {
    return this.byFile.get(f) ?? [];
  }

  lower(rs: Row[] = this.rows): number {
    return rs.filter((r) => r.ok).length;
  }

  private filesOf(g: string): number {
    return this.fileany.get(g)?.size ?? 0;
  }

  /** Every gap, by the files it stops, then the statements. */
  gaps(): GapRow[] {
    return [...this.anyg.entries()]
      .sort((a, b) => this.filesOf(b[0]) - this.filesOf(a[0]) || b[1] - a[1] || byCodePoint(a[0], b[0]))
      .map(([g, n]) => [g, this.filesOf(g), n, this.first.of(g), this.stopfirst.of(g), issueOf(g)]);
  }

  loads(f: string, lifted: Set<string>): boolean {
    if (this.parse.get(f)[0]) return false;
    return this.rowsOf(f).every((r) => r.ok || (r.gaps.length > 0 && subset(r.gaps, lifted)));
  }

  /** Gaps lifted greedily, each step the one that makes the most statements lower in full. */
  greedy(): Step[] {
    const lifted = new Set<string>();
    let freed = 0;
    const out: Step[] = [];
    const base = this.lower();
    const cands = [...this.anyg.keys()].filter((g) => !g.startsWith("lowering ") && g !== "unclassified");
    const sorted = [...cands].sort(byCodePoint);
    for (let step = 0; step < cands.length; step++) {
      let best: { n: number; any: number; g: string } | null = null;
      for (const g of sorted) {
        if (lifted.has(g)) continue;
        const with_ = new Set([...lifted, g]);
        const n = this.stopped.filter((r) => subset(r.gaps, with_)).length;
        const any = this.anyg.of(g);
        if (best === null || n > best.n || (n === best.n && any > best.any)) best = { n, any, g };
      }
      if (best === null) throw new Error("greedy: no gap left");
      lifted.add(best.g);
      out.push([step + 1, best.g, best.n - freed, base + best.n, this.files.filter((f) => this.loads(f, lifted)).length]);
      freed = best.n;
    }
    return out;
  }

  perFile(): FileRow[] {
    return this.files.map((f) => {
      const s = this.fileStop.get(f) ?? null;
      return [f, this.rowsOf(f).length, this.lower(this.rowsOf(f)), s ? s.line : null, s ? firstGap(s) : "loads"];
    });
  }

  /** By package name, case ignored. */
  perPackage(): PackageRow[] {
    const groups = new Map<string, string[]>();
    for (const f of this.files) {
      const p = packageOf(f);
      groups.set(p, [...(groups.get(p) ?? []), f]);
    }
    return [...groups.entries()]
      .sort((a, b) => byCodePoint(a[0].toLowerCase(), b[0].toLowerCase()))
      .map(([p, fs]) => {
        const rs = fs.flatMap((f) => this.rowsOf(f));
        return [p, fs.length, rs.length, this.lower(rs), fs.filter((f) => this.loads(f, new Set())).length];
      });
  }
}

function firstGap(r: Row): string {
  const g = r.gaps[0];
  if (g === undefined) throw new Error(`${r.f}:${r.line}: a stopped statement with no gap`);
  return g;
}

export const pct = (n: number, d: number) => (d ? `${pyFixed((100 * n) / d)}%` : "—");

/** A root's meta's `sources`. */
export interface Sources {
  julia_ref?: string;
  /** Each package's kind: `in-tree` or `external` (the stdlib's), `registry` (the corpus's packages). */
  packages?: Record<string, string>;
  external?: Record<string, Pin>;
  /** The corpus's packages: each one's pin, from the lock (#4082). */
  pins?: Record<string, PackagePin>;
  /** The corpus's packages: the sets each is in (#4082). */
  sets?: Record<string, string[]>;
  not_measured?: Record<string, string>;
}

/** A corpus package's pin, as the export carries it: its release, repository, folder in it, tree and commit. */
export interface PackagePin {
  version: string;
  repo: string;
  subdir?: string;
  tree: string;
  commit: string;
}

/** A package's source, for its row: `in-tree`, or its pinned commit linked (a corpus package's with its version). */
export function sourceOf(p: string, sources: Sources): string {
  const kind = sources.packages?.[p] ?? "in-tree";
  const pinned = sources.pins?.[p];
  if (kind === "registry" && pinned !== undefined) {
    const url = pinned.repo.endsWith(".git") ? pinned.repo.slice(0, -4) : pinned.repo;
    return `${pinned.version}, [\`${pinned.commit.slice(0, 10)}\`](${url}/tree/${pinned.commit}${pinned.subdir ? `/${pinned.subdir}` : ""})`;
  }
  if (kind !== "external") return kind;
  const pin = sources.external?.[p];
  if (!pin?.sha || pin.url === undefined) throw new Error(`${p}: external, with no pin`);
  const url = pin.url.endsWith(".git") ? pin.url.slice(0, -4) : pin.url;
  return `[\`${pin.sha.slice(0, 10)}\`](${url}/tree/${pin.sha})`;
}

/** Python's `s[:n]`, by code points. */
const cut = (s: string, n: number) => [...s].slice(0, n).join("");

/**
 * The page's tables, and the diagnostics it reads its notes from. With a stdlib root's `sources` (its
 * meta's), the package table says where each package's code came from.
 */
export function markdown(a: Analysis, title = "", sources: Sources | null = null): string {
  const total = a.rows.length;
  const low = a.lower();
  const full = a.files.filter((f) => a.loads(f, new Set()));
  const none = a.files.filter((f) => a.lower(a.rowsOf(f)) === 0);
  const half = a.files.filter((f) => 2 * a.lower(a.rowsOf(f)) >= a.rowsOf(f).length);
  const errs = a.files.filter((f) => a.parse.get(f)[0]);
  const errList: PyValue = errs.slice(0, 10).map((f) => tuple(f, tuple(...a.parse.get(f))));
  const out = [
    title ? `# ${title}` : "",
    "## Summary counts",
    "",
    `- files ${a.files.length}, parse errors in ${errs.length}: ${pyValue(errList)}`,
    `- statements ${pyThousands(total)}, lower ${pyThousands(low)} (${pct(low, total)}), stopped ${pyThousands(total - low)}`,
    `- outcomes ${pyDict(new Counter(a.rows.map((r) => r.out)))}`,
    `- lower but hold a foreign call: ${a.rows.filter((r) => r.out === "lowers" && !r.ok).length}`,
    `- \`include(…)\` calls that lower: ${a.rows.filter((r) => r.ok && r.include).length}`,
    `- files that lower in full (${full.length}): ${full.join(", ")}`,
    `- files that lower nothing: ${none.length}; half or more: ${half.length}`,
    "",
    "## Every gap",
    "",
    "| # | Gap | Files it stops | Statements it stops | Statements it stops first | Files it stops first | Issue |",
    "|---:|---|---:|---:|---:|---:|---|",
  ];
  a.gaps().forEach(([g, nf, n, fi, ff, iss], k) => out.push(`| ${k + 1} | ${g} | ${nf} | ${n} | ${fi} | ${ff} | ${iss} |`));
  out.push("", "## Alone", "", "| # | Gap | Statements it stops alone | Statements it stops in all | Issue |", "|---:|---|---:|---:|---|");
  const alone = [...a.anyg.keys()]
    .filter((g) => g !== "unclassified")
    .sort((x, y) => a.alone.of(y) - a.alone.of(x) || a.anyg.of(y) - a.anyg.of(x) || byCodePoint(x, y));
  alone.forEach((g, k) => out.push(`| ${k + 1} | ${g} | ${a.alone.of(g)} | ${a.anyg.of(g)} | ${issueOf(g)} |`));
  out.push(
    "",
    "## Greedy",
    "",
    `| Step | Gap lifted | Statements it frees | Statements that lower, of ${pyThousands(total)} | Files that lower in full, of ${a.files.length} |`,
    "|---:|---|---:|---:|---:|",
  );
  for (const [s, g, fr, lo, nf] of a.greedy()) out.push(`| ${s} | ${g} | ${fr} | ${pyThousands(lo)} | ${nf} |`);
  const src = sources && Object.keys(sources).length > 0 && "packages" in sources ? sources : null;
  out.push(
    "",
    "## Every package or folder",
    "",
    `| Package |${src ? " Source |" : ""} Files | Statements | Lower | % | Files that lower in full |`,
    `|---|${src ? "---|" : ""}---:|---:|---:|---:|---:|`,
  );
  for (const [p, nf, n, lo, fl] of a.perPackage()) {
    out.push(`| ${p} |${src ? ` ${sourceOf(p, src)} |` : ""} ${nf} | ${pyThousands(n)} | ${pyThousands(lo)} | ${pct(lo, n)} | ${fl} |`);
  }
  out.push("", "## Every file", "", "| File | Statements | Lower | First stop (line) | Its gap |", "|---|---:|---:|---:|---|");
  for (const [f, n, lo, ln, g] of a.perFile()) out.push(`| \`${f}\` | ${n} | ${lo} | ${ln ?? "—"} | ${g} |`);
  out.push("", "## Unclassified", "");
  const unclassified = a.stopped.filter((r) => r.gaps.length === 1 && r.gaps[0] === "unclassified");
  for (const r of unclassified.slice(0, 40)) out.push(`- ${r.f}:${r.line} ${r.out} ${cut(r.toks.join(" "), 160)}`);
  out.push("", "## Detector check: gaps in statements that lower (lifted ones too)", "");
  const fp = new Counter<string>();
  for (const r of a.rows) {
    if (r.out !== "lowers") continue;
    for (const t of r.toks) {
      const g = gapOf(t);
      if (g) fp.add(`${g}\u0000${t}`);
    }
  }
  for (const [k, n] of fp.mostCommon()) {
    const [g, t] = k.split("\u0000");
    out.push(`- ${n} ${t} ${g}`);
  }
  out.push("", "## Lifted check: gap | stopped statements holding it | holding nothing else | that lower holding it | lifted", "");
  const stops = new Counter(a.stopped.flatMap((r) => r.raw));
  const ralone = new Counter(a.stopped.filter((r) => r.raw.length === 1).map((r) => r.raw[0] ?? ""));
  const held = new Counter(a.rows.filter((r) => r.ok).flatMap((r) => r.raw));
  for (const [g, n] of stops.mostCommon()) out.push(`| ${g} | ${n} | ${ralone.of(g)} | ${held.of(g)} | ${LIFTED.has(g) ? "yes" : ""} |`);
  return `${out.join("\n")}\n`;
}

/** A root's `meta.json`: what was measured, by which Verne and Julia, and when. */
export interface Meta {
  root?: string;
  julia?: string;
  verne?: string;
  measured?: string;
  module?: string;
  drivers?: Record<string, string>;
  sources?: Sources;
}

/** A gap of the export: [name, issue], or [name, issue, refusal code]. */
export type CoverageGap = string[];
/** A file of the export: root, group, path, statements, statements that lower, and [gap index, statements it
 * stops]; then, for a file that doesn't parse clean, its parse errors (-1: the driver gave no answer). */
export type CoverageFile = [string, string, string, number, number, [number, number][]] | [string, string, string, number, number, [number, number][], number];

export interface Coverage {
  measured: string;
  verne: string;
  julia: string;
  julia_commit: string;
  roots: Record<string, { module: string | null; packages: Record<string, string> | null; not_measured: Record<string, string>;
    sets?: Record<string, string[]>; pins?: Record<string, PackagePin>; grounded: { lower: number } }>;
  gaps: CoverageGap[];
  files: CoverageFile[];
}

/** Python's `str(x)` of a meta's value: `None` for none. */
const pyStr = (x: unknown) => (x === undefined || x === null ? "None" : String(x));
const uniqueSorted = (xs: string[]) => [...new Set(xs)].sort(byCodePoint);

/**
 * The per-file export the trajectory console's coverage map reads (`src/trajectory.ts --coverage`, #2541):
 * each file's root, group (`packageOf`), statements and statements that lower, and every gap that stops
 * its statements, as an index into `gaps` and the statements it stops there, most first; with what was
 * measured, by which Verne and Julia, and when. A gap is [name, issue], or [name, issue, refusal code]
 * when `codes` has one. A file that doesn't parse clean also has its parse errors (the console's
 * ladder, parsed > lowered > tests agree, counts it as not parsed); a clean file's row is unchanged.
 * Each root's `grounded.lower` is the statements that lower in files that parse clean: the lower rung
 * counted only where the rung below it holds (#4010's D2). The dependencies' part of D2 (a unit is
 * grounded only when what it requires is) waits for the lock's edges (#4020).
 */
export function coverage(roots: readonly string[], build = BUILD, codes: Record<string, string> = CODES): Coverage {
  const index = new Map<string, number>();
  const files: CoverageFile[] = [];
  const outRoots: Coverage["roots"] = {};
  const metas: Meta[] = [];
  for (const root of roots) {
    const d = join(build, root);
    const meta: Meta = JSON.parse(readFileSync(join(d, "meta.json"), "utf8"));
    metas.push(meta);
    const { rows, parse } = load(d);
    const a = new Analysis(rows, parse);
    let grounded = 0;
    for (const f of a.files) {
      const rs = a.rowsOf(f);
      const stops = new Counter(rs.filter((r) => !r.ok).flatMap((r) => r.gaps));
      const gaps = [...stops.entries()]
        .sort((x, y) => y[1] - x[1] || byCodePoint(x[0], y[0]))
        .map(([g, n]): [number, number] => {
          if (!index.has(g)) index.set(g, index.size);
          return [index.get(g) ?? 0, n];
        });
      const errs = a.parse.get(f)[0];
      if (errs === 0) grounded += a.lower(rs);
      files.push(errs === 0 ? [root, packageOf(f), f, rs.length, a.lower(rs), gaps] : [root, packageOf(f), f, rs.length, a.lower(rs), gaps, errs]);
    }
    const src = meta.sources ?? {};
    outRoots[root] = { module: meta.module ?? null, packages: src.packages ?? null, not_measured: nonEmpty(src.not_measured) ?? {},
      ...(src.sets ? { sets: src.sets } : {}), ...(src.pins ? { pins: src.pins } : {}), grounded: { lower: grounded } };
  }
  const one = (k: "verne" | "julia") => uniqueSorted(metas.map((m) => pyStr(m[k]))).join(" / ");
  const measured = metas.map((m) => m.measured ?? "").reduce((x, y) => (byCodePoint(y, x) > 0 ? y : x));
  return {
    measured,
    verne: one("verne"),
    julia: one("julia"),
    julia_commit: uniqueSorted(metas.map((m) => m.sources?.julia_ref ?? "")).join(" / "),
    roots: outRoots,
    gaps: [...index.keys()].map((g) => [g, issueOf(g), ...(Object.hasOwn(codes, g) ? [codes[g] ?? ""] : [])]),
    files,
  };
}

/** Python's `x or {}` on a dict: an empty one counts as none. */
const nonEmpty = <T extends object>(x: T | undefined | null) => (x && Object.keys(x).length > 0 ? x : null);

/** The export as JSON with a gap or a file a line, so that a regeneration's diff shows what moved. */
export function dumpCoverage(c: Coverage): string {
  const { gaps, files, ...rest } = c;
  const head = pyDumps(rest);
  const rows = (xs: unknown[]) => xs.map((x) => pyDumps(x)).join(",\n ");
  return `${head.slice(0, -1)},\n"gaps": [${rows(gaps)}],\n"files": [${rows(files)}]}\n`;
}

/** Python's `bytes.fromhex`: pairs of hex digits, ASCII white space between them; null where Python raises. */
export function fromHex(s: string): Buffer | null {
  const out: number[] = [];
  let i = 0;
  while (i < s.length) {
    if (/[ \t\n\v\f\r]/.test(s[i] ?? "")) {
      i++;
      continue;
    }
    const pair = s.slice(i, i + 2);
    if (!/^[0-9a-fA-F]{2}$/.test(pair)) return null;
    out.push(Number.parseInt(pair, 16));
    i += 2;
  }
  return Buffer.from(out);
}

/**
 * A driver's answer to `ir`, read: `lowers`, `refused` (an `unreachable` in the top code),
 * `refused-body` (in a method body only), `error`, `none` or `bad-output`.
 */
export function outcome(line: string): string {
  if (line === "error" || line === "none") return line;
  const bytes = fromHex(line);
  if (bytes === null) return "bad-output";
  const t = new TextDecoder("utf-8").decode(bytes);
  if (splitLines(t).some((x) => x === "unreachable")) {
    const top = t.split("\nbody\n")[0] ?? "";
    return splitLines(top).includes("unreachable") ? "refused" : "refused-body";
  }
  return "lowers";
}

/** A stdlib package's pin, from its `NAME.version` file. */
export interface Pin {
  sha?: string;
  url?: string;
  branch?: string;
}

const PIN = new RegExp(String.raw`^${SPACE}*([A-Z0-9_]+?)_(SHA1|GIT_URL|BRANCH)${SPACE}*:?=${SPACE}*((?:(?!${SPACE})[\s\S])+)`, "u");
const PIN_KEY: Record<string, keyof Pin> = { SHA1: "sha", GIT_URL: "url", BRANCH: "branch" };

/** A stdlib `NAME.version` file's pin: {sha, url, branch}. */
export function parseVersion(text: string): Pin {
  const out: Pin = {};
  for (const line of splitLines(text)) {
    const m = PIN.exec(line);
    const key = m ? PIN_KEY[m[2] ?? ""] : undefined;
    if (m && key) out[key] = m[3] ?? "";
  }
  return out;
}

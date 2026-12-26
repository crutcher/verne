/**
 * Every refusal names its site (#2544). A site that refuses what Verne doesn't support yet throws
 * `Exception::Refused(N)` (its spec, `refused N`), and the cli prints `not supported by verne yet [RN]`.
 * `tests/refusals/registry.tsv` names each code and ties it to the open issues whose work lifts it; the
 * bare `Exception::Unsupported` that names no site is left one crate at a time, and
 * `tests/refusals/unmigrated.tsv` holds each file's count of it, which may only fall.
 *
 *     bun tools/typescript/src/refusals.ts              the tally: each code, its name, issues and sites
 *     bun tools/typescript/src/refusals.ts --check      the registry and the code agree (offline), and every
 *                                                       cited issue is open (on GitHub)
 *     bun tools/typescript/src/refusals.ts --refresh    rewrite unmigrated.tsv with today's counts, which
 *                                                       may only fall
 *     bun tools/typescript/src/refusals.ts --assign FILE [--issue N] [--skip FN,…]
 *                                                       the codemod: give each bare refusal in FILE (an `.rt`)
 *                                                       a code from FILE's range, in the code and in the spec
 *                                                       function its `ensures` names, and add registry rows
 *                                                       for the hand to finish (their `what` starts `TODO`)
 *
 * `--check` exits 1 for a problem, 2 if the offline checks pass but GitHub can't be asked (as
 * `unsupported.ts --check` does; presubmit warns).
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { states } from "./unsupported.ts";

export const REGISTRY = "tests/refusals/registry.tsv";
export const UNMIGRATED = "tests/refusals/unmigrated.tsv";
const HEADER = "code\tname\tcrate\tfunction\tissues\twhat";

/** One registered code: the number the site throws, its stable name, where it is, what lifts it. */
export interface Code {
  code: number;
  name: string;
  crate: string;
  func: string;
  issues: number[];
  what: string;
}

/** The registry's rows, and the problems found reading it (each with its line). */
export function parseRegistry(text: string): { codes: Code[]; problems: string[] } {
  const codes: Code[] = [];
  const problems: string[] = [];
  const lines = text.split("\n");
  if (lines[0] !== HEADER) problems.push(`line 1: the header must be \`${HEADER.replaceAll("\t", "<tab>")}\``);
  const byCode = new Map<number, number>();
  const byName = new Map<string, number>();
  lines.slice(1).forEach((line, i) => {
    const at = i + 2;
    if (line === "") return;
    const cells = line.split("\t");
    if (cells.length !== 6) { problems.push(`line ${at}: ${cells.length} cells, not 6`); return; }
    const [code, name, crate, func, issues, what] = cells as [string, string, string, string, string, string];
    if (!/^[1-9]\d*$/.test(code)) problems.push(`line ${at}: the code \`${code}\` isn't a positive number`);
    if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(name)) problems.push(`line ${at}: the name \`${name}\` isn't dotted lower case (crate.module.function)`);
    const ns = [...issues.matchAll(/#(\d+)/g)].map((m) => Number(m[1]));
    if (ns.length === 0) problems.push(`line ${at}: ${name} cites no issue (\`#N\`, comma-separated)`);
    if (what.trim() === "") problems.push(`line ${at}: ${name} says nothing of what it refuses`);
    if (/^TODO\b/.test(what)) problems.push(`line ${at}: ${name}'s \`what\` is still the codemod's TODO: say what it refuses, and cite the issue that lifts it`);
    const n = Number(code);
    if (byCode.has(n)) problems.push(`line ${at}: the code ${n} is also on line ${byCode.get(n)}`);
    if (byName.has(name)) problems.push(`line ${at}: the name ${name} is also on line ${byName.get(name)}`);
    if (codes.length > 0 && n <= codes[codes.length - 1]!.code) problems.push(`line ${at}: the rows aren't in code order`);
    byCode.set(n, at);
    byName.set(name, at);
    codes.push({ code: n, name, crate, func, issues: ns, what });
  });
  return { codes, problems };
}

/** Whether a file holds tests only, whose codes are expectations rather than sites. */
export function isTestFile(path: string): boolean {
  const base = path.split("/").pop() ?? "";
  return base === "tests.rt" || base.endsWith("_tests.rt");
}

/** One use of a code: the file, its line, the code, and whether it is a test's expectation. */
export interface Use {
  file: string;
  line: number;
  code: number;
  test: boolean;
}

const RT_USE = /Exception::Refused\((\d+)\)/g;
const SPEC_USE = /\brefused (\d+)\b/g;
const BARE = /Exception::Unsupported\b/g;
const BARE_ONE = /Exception::Unsupported\b/;

/** The codes a file uses (`Exception::Refused(N)` in Rattle, `refused N` in AnTT), and its bare refusals. */
export function scanText(file: string, text: string): { uses: Use[]; bare: number } {
  const uses: Use[] = [];
  const spec = file.endsWith(".antt");
  text.split("\n").forEach((l, i) => {
    for (const m of l.matchAll(spec ? SPEC_USE : RT_USE)) uses.push({ file, line: i + 1, code: Number(m[1]), test: !spec && isTestFile(file) });
  });
  const bare = spec || isTestFile(file) ? 0 : [...text.matchAll(BARE)].length;
  return { uses, bare };
}

function walk(dir: string, out: string[]): void {
  for (const f of readdirSync(dir)) {
    if (f.startsWith(".") || f.startsWith("bazel-") || f === "node_modules" || f === "target") continue;
    const p = join(dir, f);
    const s = statSync(p, { throwIfNoEntry: false });
    if (!s) continue;
    if (s.isDirectory()) walk(p, out);
    else if (f.endsWith(".rt") || f.endsWith(".antt")) out.push(p);
  }
}

/** Every use of a code under crates/ and tests/, and each file's count of bare refusals. */
export function scan(root: string = ROOT): { uses: Use[]; bare: Map<string, number> } {
  const files: string[] = [];
  for (const d of ["crates", "tests"]) walk(join(root, d), files);
  const uses: Use[] = [];
  const bare = new Map<string, number>();
  for (const p of files.sort()) {
    const file = relative(root, p);
    const r = scanText(file, readFileSync(p, "utf8"));
    uses.push(...r.uses);
    if (r.bare > 0) bare.set(file, r.bare);
  }
  return { uses, bare };
}

/** `unmigrated.tsv`: each file's allowed count of bare refusals. */
export function parseUnmigrated(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const line of text.split("\n")) {
    if (line === "" || line.startsWith("#")) continue;
    const [file, n] = line.split("\t");
    out.set(file ?? "", Number(n));
  }
  return out;
}

export function showUnmigrated(bare: Map<string, number>): string {
  const head = "# Each file's count of bare `Exception::Unsupported` (#2544), which may only fall: rewrite with\n" +
    "# `bun tools/typescript/src/refusals.ts --refresh` after moving sites to `Exception::Refused(N)`.\n";
  return head + [...bare].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([f, n]) => `${f}\t${n}\n`).join("");
}

/** The offline problems: the registry's own, codes used but not registered, codes registered but used by
 * no site, and bare refusals beyond a file's allowance. */
export function problems(codes: Code[], uses: Use[], bare: Map<string, number>, allowed: Map<string, number>): string[] {
  const out: string[] = [];
  const known = new Map(codes.map((c) => [c.code, c]));
  for (const u of uses) if (!known.has(u.code)) out.push(`${u.file}:${u.line}: the code ${u.code} isn't in ${REGISTRY}`);
  const sited = new Set(uses.filter((u) => !u.test && u.file.endsWith(".rt")).map((u) => u.code));
  for (const c of codes) if (!sited.has(c.code)) out.push(`${REGISTRY}: ${c.code} (${c.name}) is thrown by no site: drop its row`);
  for (const [f, n] of bare) {
    const may = allowed.get(f) ?? 0;
    if (n > may) out.push(`${f}: ${n} bare \`Exception::Unsupported\`, ${may} allowed: give the new refusal a code (\`Exception::Refused(N)\`, registered in ${REGISTRY})`);
  }
  return out;
}

/** A file's range of codes, from `tests/refusals/README.md`'s table (`| a–b | crate, file |` or `| a–b | crate |`):
 * the row naming the file itself first, then the crate's alone, then the crate's "any other file". */
export function rangeOf(readme: string, file: string): [number, number] | null {
  const parts = file.split("/");
  const crate = parts[0] === "crates" && parts[1] === "verne" ? parts[2] : parts[1];
  const base = parts[parts.length - 1] ?? "";
  const rows: { lo: number; hi: number; crate: string; rest: string }[] = [];
  for (const m of readme.matchAll(/^\| (\d+)[–-](\d+) \| ([^|]+?) \|$/gm)) {
    const [c, ...rest] = m[3]!.split(", ");
    rows.push({ lo: Number(m[1]), hi: Number(m[2]), crate: c!.trim(), rest: rest.join(", ").trim() });
  }
  const mine = rows.filter((r) => r.crate === crate);
  const pick = mine.find((r) => r.rest !== "" && new RegExp(`(^|[ (])${base.replace(".", "\\.")}\\b`).test(r.rest)) ??
    mine.find((r) => r.rest === "") ?? mine.find((r) => r.rest === "any other file");
  return pick ? [pick.lo, pick.hi] : null;
}

/** A bare refusal in an `.rt` file: its line (from 1), the function it is in, and the spec function that
 * function's first `ensures` names (`result ≡ (e.call …)` names `call`). */
export interface Site {
  line: number;
  fn: string;
  spec: string | null;
}

export function sitesIn(text: string): Site[] {
  const out: Site[] = [];
  let fn = "";
  let spec: string | null = null;
  let header = false;
  text.split("\n").forEach((l, i) => {
    const f = /^\s*(?:pub(?:\([^)]*\))?\s+)?fn\s+(\w+)/.exec(l);
    if (f) { fn = f[1]!; spec = null; header = true; }
    if (header) {
      const e = /\bensures\b.*≡\s*\(*\s*\w+\.(\w+)/.exec(l);
      if (e && spec === null) spec = e[1]!;
      if (/^\s*\{\s*$/.test(l) || (!f && !/\bensures\b|\brequires\b|\btotal_if\b|\bwhere\b/.test(l) && /\{\s*$/.test(l))) header = false;
    }
    if (/^\s*\/\//.test(l)) return;
    for (const _ of l.matchAll(BARE)) out.push({ line: i + 1, fn, spec });
  });
  return out;
}

/** Where a spec function says `unsupported`: each line (from 1) and column, in a span that starts at its
 * signature (`… NAME :`) and runs over its clauses and their indented continuations. */
export function specSites(text: string, name: string): { line: number; col: number }[] {
  const lines = text.split("\n");
  const sig = new RegExp(`^(?:(?:abbrev|unfoldable|pub)\\s+)*${name}(?: \\{[^}]*\\})? :`);
  const start = lines.findIndex((l) => sig.test(l));
  if (start < 0) return [];
  const out: { line: number; col: number }[] = [];
  for (let i = start; i < lines.length; i++) {
    const l = lines[i]!;
    if (i > start && !(l.startsWith(`${name} `) || /^\s+\S/.test(l) || l.startsWith("unfolding"))) break;
    for (const m of l.matchAll(/\bunsupported\b/g)) out.push({ line: i + 1, col: m.index! });
  }
  return out;
}

/** One function's sites with their codes, and whether its spec took them. */
export interface Assigned {
  fn: string;
  spec: string | null;
  specFile: string | null;
  lines: number[];
  codes: number[];
  specDone: boolean;
}

/** Codes for a file's sites: one each where the spec says `unsupported` as often as the code (in the
 * same order), one for all where the spec says it once, and one each, the spec left to the hand, else. */
export function plan(sites: Site[], specCount: (spec: string) => number, first: number): Assigned[] {
  const byFn = new Map<string, Site[]>();
  for (const s of sites) byFn.set(s.fn, [...(byFn.get(s.fn) ?? []), s]);
  const out: Assigned[] = [];
  let next = first;
  for (const [fn, ss] of byFn) {
    const spec = ss[0]!.spec;
    const m = spec === null ? 0 : specCount(spec);
    const shared = m === 1 && ss.length > 1;
    const codes = shared ? ss.map(() => next) : ss.map((_, i) => next + i);
    next += shared ? 1 : ss.length;
    out.push({ fn, spec, specFile: null, lines: ss.map((s) => s.line), codes, specDone: m === ss.length || shared });
  }
  return out;
}

/** The spec's `unsupported` at a place, as `refused N`: bare at the end of a clause, else in parentheses. */
function specRefusal(line: string, col: number, code: number): string {
  const end = col + "unsupported".length;
  const bare = line.slice(0, col).endsWith("= ") && line.slice(end).trim() === "";
  return line.slice(0, col) + (bare ? `refused ${code}` : `(refused ${code})`) + line.slice(end);
}

/** A spec file with `refused` imported beside the `unsupported` its header imports. */
export function importRefused(text: string): string {
  const lines = text.split("\n");
  let end = lines.findIndex((l) => /^(abbrev |unfoldable |pub data|pub record|data |record |pub [^ ]+ :|[^ -][^ ]* :)/.test(l));
  if (end < 0) end = lines.length;
  if (lines.slice(0, end).some((l) => !l.startsWith("--") && /\brefused\b/.test(l))) return text;
  const i = lines.slice(0, end).findIndex((l) => !l.startsWith("--") && /\bunsupported\b/.test(l));
  if (i < 0) return text;
  lines[i] = lines[i]!.replace(/\bunsupported\b/, "unsupported, refused");
  return lines.join("\n");
}

function assign(file: string, args: string[]): number {
  const at = (flag: string) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
  const issue = at("--issue") ?? "2544";
  const skip = new Set((at("--skip") ?? "").split(",").filter((x) => x !== ""));
  const readme = readFileSync(join(ROOT, "tests/refusals/README.md"), "utf8");
  const range = rangeOf(readme, file);
  if (range === null) { console.log(`${file}: no range in tests/refusals/README.md`); return 1; }
  const regText = readFileSync(join(ROOT, REGISTRY), "utf8");
  const reg = parseRegistry(regText);
  const taken = [...reg.codes.map((c) => c.code), ...scan().uses.map((u) => u.code)].filter((c) => c >= range[0] && c <= range[1]);
  const first = taken.length === 0 ? range[0] : Math.max(...taken) + 1;
  const src = readFileSync(join(ROOT, file), "utf8");
  const sites = sitesIn(src).filter((s) => !skip.has(s.fn));
  const specDir = join(ROOT, file.replace(/\/src\/.*$/, "/specs"));
  const specFiles = readdirSync(specDir).filter((f) => f.endsWith(".antt")).map((f) => join(specDir, f));
  const specOf = new Map<string, string | null>();
  const findSpec = (name: string) => {
    if (!specOf.has(name)) specOf.set(name, specFiles.find((p) => specSites(readFileSync(p, "utf8"), name).length > 0 ||
      new RegExp(`^(?:(?:abbrev|unfoldable|pub)\\s+)*${name}(?: \\{[^}]*\\})? :`, "m").test(readFileSync(p, "utf8"))) ?? null);
    return specOf.get(name)!;
  };
  const count = (name: string) => { const p = findSpec(name); return p === null ? 0 : specSites(readFileSync(p, "utf8"), name).length; };
  const planned = plan(sites, count, first);
  const last = Math.max(first - 1, ...planned.flatMap((a) => a.codes));
  if (last > range[1]) { console.log(`${file}: the codes would run past its range's end, ${range[1]}`); return 1; }
  // The code.
  const lines = src.split("\n");
  for (const a of planned) {
    a.lines.forEach((ln, i) => { lines[ln - 1] = lines[ln - 1]!.replace(BARE_ONE, `Exception::Refused(${a.codes[i]})`); });
  }
  writeFileSync(join(ROOT, file), lines.join("\n"));
  // The specs.
  for (const a of planned) {
    if (!a.specDone || a.spec === null) continue;
    const p = findSpec(a.spec)!;
    a.specFile = relative(ROOT, p);
    const sl = readFileSync(p, "utf8").split("\n");
    const at2 = specSites(sl.join("\n"), a.spec);
    // Right to left within a line, so columns stay put.
    [...at2.entries()].reverse().forEach(([i, s]) => { sl[s.line - 1] = specRefusal(sl[s.line - 1]!, s.col, a.codes[Math.min(i, a.codes.length - 1)]!); });
    let text = sl.join("\n");
    text = importRefused(text);
    writeFileSync(p, text);
  }
  // The registry: a row for each code, its `what` left to the hand.
  const crate = file.split("/")[2] ?? "";
  const mod = (file.split("/").pop() ?? "").replace(/\.rt$/, "");
  const rows = regText.split("\n").slice(1).filter((l) => l !== "");
  for (const a of planned) {
    const distinct = [...new Set(a.codes)];
    distinct.forEach((c, i) => {
      const ln = a.lines[a.codes.indexOf(c)]!;
      const name = `${crate}.${mod}.${a.fn}${distinct.length > 1 ? `.${i + 1}` : ""}`;
      rows.push([c, name, crate, `${mod}::${a.fn}`, `#${issue}`, `TODO ${src.split("\n")[ln - 1]!.trim().replaceAll("\t", " ")}`].join("\t"));
    });
  }
  rows.sort((x, y) => Number(x.split("\t")[0]) - Number(y.split("\t")[0]));
  writeFileSync(join(ROOT, REGISTRY), [HEADER, ...rows, ""].join("\n"));
  for (const a of planned) {
    const where = a.spec === null ? "no spec named" : a.specDone ? `${a.specFile ?? "?"}: ${a.spec}` : `spec ${a.spec}: BY HAND (${count(a.spec)} \`unsupported\` there)`;
    console.log(`${a.fn}\tlines ${a.lines.join(",")}\tcodes ${[...new Set(a.codes)].join(",")}\t${where}`);
  }
  console.log(`${file}: ${sites.length} sites, codes ${first}–${last}; finish each row's \`what\` (and its issues) in ${REGISTRY}, then --refresh`);
  return 0;
}

export function main(args: string[]): number {
  const reg = parseRegistry(readFileSync(join(ROOT, REGISTRY), "utf8"));
  const { uses, bare } = scan();
  const allowed = parseUnmigrated(readFileSync(join(ROOT, UNMIGRATED), "utf8"));
  const a = args.indexOf("--assign");
  if (a >= 0) return assign(args[a + 1] ?? "", args);
  if (args.includes("--refresh")) {
    const grew = [...bare].filter(([f, n]) => n > (allowed.get(f) ?? 0));
    for (const [f, n] of grew) console.log(`${f}: ${n} bare refusals, more than the ${allowed.get(f) ?? 0} allowed: not refreshed`);
    if (grew.length > 0) return 1;
    writeFileSync(join(ROOT, UNMIGRATED), showUnmigrated(bare));
    const total = [...bare.values()].reduce((a, b) => a + b, 0);
    console.log(`${UNMIGRATED}: ${total} bare refusals in ${bare.size} files`);
    return 0;
  }
  if (!args.includes("--check")) {
    const st = states([...new Set(reg.codes.flatMap((c) => c.issues))]);
    for (const c of reg.codes) {
      const sites = uses.filter((u) => u.code === c.code && !u.test && u.file.endsWith(".rt")).length;
      console.log(`R${c.code}\t${c.name}\t${c.issues.map((n) => `#${n} ${st?.get(n) ?? "?"}`).join(", ")}\t${sites} sites\t${c.what}`);
    }
    const total = [...bare.values()].reduce((a, b) => a + b, 0);
    console.log(`${reg.codes.length} codes; ${total} bare refusals left in ${bare.size} files`);
    return 0;
  }
  const bad = [...reg.problems.map((p) => `${REGISTRY}: ${p}`), ...problems(reg.codes, uses, bare, allowed)];
  for (const p of bad) console.log(p);
  if (bad.length > 0) return 1;
  const issues = [...new Set(reg.codes.flatMap((c) => c.issues))].sort((a, b) => a - b);
  const st = states(issues);
  if (st === null) { console.log("refusals: the registry and the code agree; the issues' states unchecked, since GitHub can't be asked"); return 2; }
  const closed = reg.codes.filter((c) => c.issues.every((n) => st.get(n) === "CLOSED"));
  for (const c of closed) {
    console.log(`${REGISTRY}: R${c.code} (${c.name}) cites only closed issues (${c.issues.map((n) => `#${n}`).join(", ")}): if it is lifted, drop the site; else cite the open issue that would lift it`);
  }
  if (closed.length > 0) return 1;
  const total = [...bare.values()].reduce((a, b) => a + b, 0);
  console.log(`${reg.codes.length} refusal codes, each thrown and lifted by an open issue; ${total} bare refusals left in ${bare.size} files`);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

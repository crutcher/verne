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

export function main(args: string[]): number {
  const reg = parseRegistry(readFileSync(join(ROOT, REGISTRY), "utf8"));
  const { uses, bare } = scan();
  const allowed = parseUnmigrated(readFileSync(join(ROOT, UNMIGRATED), "utf8"));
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

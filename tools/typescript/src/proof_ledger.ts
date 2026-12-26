/**
 * Proof ledgers (#369; ported from `tools/python/proof_ledger.py`, #829): what each crate claims, how
 * each claim stands, and what it rests on.
 *
 *     bun tools/typescript/src/proof_ledger.ts              check every ledger, and print the stack's status
 *     bun tools/typescript/src/proof_ledger.ts --claim ID   one claim, and everything it rests on
 *     bun tools/typescript/src/proof_ledger.ts --missing    the contracts no ledger row cites: each crate's
 *                                                           public Rattle functions with an `ensures` (not
 *                                                           tests, not a crate's `driver` package), and
 *                                                           each opted-in test library's
 *     bun tools/typescript/src/proof_ledger.ts --missing --since REF
 *                                                           only those added since the git revision REF
 *                                                           (presubmit warns of these for `origin/main`: a
 *                                                           new public contract wants a row, or a reason it
 *                                                           needs none)
 *
 * A ledger is `crates/GROUP/NAME/PROOFS.md`, or `docs/PROOFS.md` for the stack. A library or driver under
 * `tests/` (a package with a `rattle_library` or `rattle_binary` and a `src/`) has one if it opts in by
 * having the file, `tests/drivers/bigint/PROOFS.md`, and is then read as a crate named by its target,
 * `bigint_driver` (#1096). Its claims are the rows of a table with the columns `Id | Claim | Status |
 * Rests on`:
 *
 * | Id | Claim | Status | Rests on |
 * |---|---|---|---|
 * | `normalize.nfc` | `nfc` is `specs.nfc` | proved: `nfc` | `normalize.compose`, `normalize.nfd` |
 *
 * The status is one of:
 * - `proved: `NAME``: a Rattle function with an `ensures` clause in the crate's `src/`, or a public
 *   theorem in its `.antt` files;
 * - `proved: `NAME`, assuming: TEXT`: the same, under assumptions given in words;
 * - `checked: `NAME` …`: a test function (`fn NAME`) in the crate or `tests/`, `difftest CRATE OP`, an
 *   operation in `tools/typescript/lib/difftest_gens/CRATE.ts`'s `CRATE`, a script under `tools/` that presubmit runs, or the path of
 *   a script that an `sh_test` beside it runs;
 * - `proved: `marks``: the crate's root is `#![total]` and `#![never_panics]`, so the build proves that
 *   every function ends and never panics, but those that state an exemption (ADR 0004). Every crate's
 *   ledger has this row, as `CRATE.marks` (or `open: #N` while its root lacks a mark): the tool
 *   refuses a ledger without it (#1096);
 * - `composed`: only in `docs/PROOFS.md`, a claim that is its parts;
 * - `open: #N`: not yet shown, with its issue.
 *
 * A claim's own status is the weakest it can be: `proved`, then `assuming`, then `checked`, then
 * `open`. Its transitive status is the weakest over it and everything it rests on, so a claim is fully
 * proved only when everything under it is.
 *
 * Presubmit runs it in every agent's checks, so its command line and output stay as the Python tool's
 * were, byte for byte. Python's regular expressions know Unicode word characters and whitespace;
 * `WORD`, `SPACE` and `B` (Python's `\b`) stand in for them here.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { crateDirs } from "../lib/crate_dirs.ts";
import { type Crate, crates as packages } from "../lib/crate_size.ts";
import { comparePaths, pyStrip, ROOT, SPACE, splitLines, walk, WORD } from "../lib/toolkit.ts";

/** The order of strength, strongest first. */
export const LEVELS = ["proved", "assuming", "checked", "open"] as const;
export type Level = (typeof LEVELS)[number] | "composed";

const ID = /^[a-z][a-z0-9_]*(\.[a-z0-9_-]+)+$/;

/** Python's `\b`, which knows Unicode word characters. */
const B = `(?:(?<=${WORD})(?!${WORD})|(?<!${WORD})(?=${WORD}))`;
/** Python's `^` and `$` under `re.M`: at a `\n` only (JavaScript's `m` also takes `\r`, U+2028 and U+2029). */
const BOL = "(?:^|(?<=\\n))";
const EOL = "(?=\\n|$)";
const TRAILING = new RegExp(`${SPACE}+$`, "u");
const pyRstrip = (s: string) => s.replace(TRAILING, "");

/** Python's `re.escape`, as far as a JavaScript pattern (in `u` mode, which refuses needless escapes) needs. */
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** Python's `read_text`: universal newlines. */
const universal = (text: string) => text.replace(/\r\n?/g, "\n");

/** A file's text as Python's `read_text(errors="replace")` gives it. */
const readText = (path: string) => universal(readFileSync(path, "utf8"));

/** `Path.suffix`: from the name's last dot, unless the dot starts or ends it. */
function suffix(name: string): string {
  const i = name.lastIndexOf(".");
  return i > 0 && i < name.length - 1 ? name.slice(i) : "";
}

const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

/** Python's `repr` of a string: what the column check's message shows. */
export function pyRepr(s: string): string {
  const quote = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = quote;
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    if (ch === "\\" || ch === quote) out += `\\${ch}`;
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20 || (c >= 0x7f && c < 0xa0)) out += `\\x${c.toString(16).padStart(2, "0")}`;
    else out += ch;
  }
  return out + quote;
}

export interface Claim {
  id: string;
  text: string;
  status: string;
  level: Level;
  name: string | null;
  rests: string[];
  where: string;
}

/** The backticked names in a cell, in order. */
export const ticked = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? "");

/** A status cell's level and the name it cites, or an error. */
export function parseStatus(cell: string): { level: Level | null; name: string | null; error: string | null } {
  const s = pyStrip(cell);
  if (s === "composed") return { level: "composed", name: null, error: null };
  let m = /^proved: `([^`]+)`(, assuming: .+)?$/u.exec(s);
  if (m) return { level: m[2] !== undefined ? "assuming" : "proved", name: m[1] ?? "", error: null };
  m = /^checked: `([^`]+)`/u.exec(s);
  if (m) return { level: "checked", name: m[1] ?? "", error: null };
  if (/^open: #\d/u.test(s)) return { level: "open", name: null, error: null };
  return { level: null, name: null, error: `a status is \`proved: \`NAME\`\`, \`checked: \`NAME\`\`, \`composed\` or \`open: #N\`, not \`${s}\`` };
}

/** Python's `str.strip(chars)` for one character. */
function stripChar(s: string, ch: string): string {
  let a = 0;
  let b = s.length;
  while (a < b && s[a] === ch) a++;
  while (b > a && s[b - 1] === ch) b--;
  return s.slice(a, b);
}

/** The claims of a ledger's table, and the errors found. */
export function parseLedger(path: string, text: string): { claims: Claim[]; errors: string[] } {
  const claims: Claim[] = [];
  const errors: string[] = [];
  const rows = splitLines(text).filter((l) => l.startsWith("|"));
  if (rows.length < 2) return { claims, errors: [`${path}: no table of claims`] };
  const head = stripChar(rows[0] ?? "", "|").split("|").map(pyStrip);
  if (head.join("\0") !== ["Id", "Claim", "Status", "Rests on"].join("\0")) {
    return { claims, errors: [`${path}: the table's columns are \`Id | Claim | Status | Rests on\`, not [${head.map(pyRepr).join(", ")}]`] };
  }
  rows.slice(2).forEach((row, i) => {
    const n = i + 3;
    const cells = stripChar(pyStrip(row), "|").split("|").map(pyStrip);
    const where = `${path}, row ${n - 2}`;
    if (cells.length !== 4) {
      errors.push(`${where}: ${cells.length} cells, not 4`);
      return;
    }
    const [idCell = "", text = "", statusCell = "", restsCell = ""] = cells;
    const ids = ticked(idCell);
    if (ids.length !== 1 || !ID.test(ids[0] ?? "")) {
      errors.push(`${where}: an id is one backticked \`crate.name\`, not \`${idCell}\``);
      return;
    }
    const { level, name, error } = parseStatus(statusCell);
    if (error !== null || level === null) {
      errors.push(`${where}: ${error}`);
      return;
    }
    claims.push({ id: ids[0] ?? "", text, status: statusCell, level, name, rests: ticked(restsCell), where });
  });
  return { claims, errors };
}

/**
 * The libraries and drivers under `tests/` that keep a ledger (#1096): each package of `found` under
 * `tests/` that has a `PROOFS.md`, by its target's name, which is the prefix of its ledger's ids
 * (`bigint_driver.marks`). Having the file opts a package in: its claims are counted, checked as a
 * crate's are, and `--missing` asks for a row for each of its contracts.
 */
export function testLibraries(root: string, found: Crate[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const { pkg, target } of [...found].sort((a, b) => comparePaths(a.pkg, b.pkg))) {
    if (pkg.split("/")[0] !== "tests" || !existsSync(join(root, pkg, "PROOFS.md"))) continue;
    const had = out.get(target);
    if (had !== undefined) throw new Error(`two ledgers' packages named ${target}: ${had} and ${pkg}`);
    out.set(target, pkg);
  }
  return out;
}

/** Every package with a ledger to read: the crates (`crate_dirs`), then the test libraries that opt in. */
export function ledgerDirs(root: string = ROOT): Map<string, string> {
  const out = new Map(crateDirs(root));
  for (const [name, pkg] of testLibraries(root, packages(root))) {
    const had = out.get(name);
    if (had !== undefined) throw new Error(`a crate and a test library are both named ${name}: ${had} and ${pkg}`);
    out.set(name, pkg);
  }
  return out;
}

/**
 * The repository a run reads: its root, and each crate's directory relative to it, by name (#778;
 * `ledgerDirs`', unless a test gives its own: the crates and the test libraries with a ledger). It keeps each file's text, so make a new one after a
 * file changes.
 */
export class Repo {
  private texts = new Map<string, string>();
  private files = new Map<string, string[]>();

  constructor(
    readonly root: string = ROOT,
    readonly crates: Map<string, string> = ledgerDirs(root),
  ) {}

  rel(crate: string): string {
    const rel = this.crates.get(crate);
    if (rel === undefined) throw new Error(`no crate named ${crate}`);
    return rel;
  }

  base(crate: string): string {
    return join(this.root, this.rel(crate));
  }

  text(path: string): string {
    let text = this.texts.get(path);
    if (text === undefined) {
      text = readText(path);
      this.texts.set(path, text);
    }
    return text;
  }

  /** The crate's files with one of `suffixes`, sorted as Python sorts paths. */
  crateFiles(crate: string, suffixes: string[]): string[] {
    const key = `${crate}\0${suffixes.join("\0")}`;
    let out = this.files.get(key);
    if (out === undefined) {
      out = walk(this.base(crate), "").filter((p) => suffixes.includes(suffix(p.slice(p.lastIndexOf("/") + 1))));
      this.files.set(key, out);
    }
    return out;
  }

  /** Every ledger's path and the crate it belongs to (null for the stack's). */
  ledgers(): [string, string | null][] {
    const out: [string, string | null][] = [...this.crates.keys()]
      .map((n): [string, string] => [join(this.base(n), "PROOFS.md"), n])
      .filter(([p]) => existsSync(p))
      .sort(([a, na], [b, nb]) => comparePaths(a, b) || (na < nb ? -1 : na > nb ? 1 : 0));
    const stack = join(this.root, "docs", "PROOFS.md");
    if (existsSync(stack)) out.push([stack, null]);
    return out;
  }

  shown(path: string): string {
    return path.startsWith(this.root + "/") ? relative(this.root, path) : path;
  }
}

/**
 * Whether `name` is a function with an `ensures` in the crate's code, or a public theorem in its AnTT
 * files.
 */
export function theoremExists(repo: Repo, crate: string, name: string): boolean {
  if (name === "marks") {
    const roots = ["lib.rt", "main.rt"].map((n) => join(repo.base(crate), "src", n));
    const root = roots.find((r) => existsSync(r));
    const text = root !== undefined ? repo.text(root) : "";
    return /#!\[total(\(|\])/.test(text) && text.includes("#![never_panics]");
  }
  const last = name.split("::").at(-1) ?? "";
  // A function with clauses has its body's `{` on a line of its own (indented, for a method), and its
  // clauses hold braces of their own. The signature is what comes before, cut at the next `fn`, so that
  // a function with no clauses can't borrow the next one's.
  const fn = new RegExp(`${B}fn ${esc(last)}${B}(.*?)\\n[ \\t]*\\{[ \\t]*\\n`, "gsu");
  // A trait's method states its contract on a declaration with no body, ended by `;`.
  const decl = new RegExp(`${B}fn ${esc(last)}${B}`, "gu");
  const fnSplit = new RegExp(`${B}fn `, "u");
  const ensures = new RegExp(`${B}ensures${B}`, "u");
  const fnLine = new RegExp(`^${SPACE}*(pub )?fn `, "u");
  for (const p of repo.crateFiles(crate, [".rt"])) {
    const text = repo.text(p);
    for (const m of text.matchAll(fn)) {
      const signature = (m[1] ?? "").split(fnSplit)[0] ?? "";
      if (ensures.test(signature)) return true;
    }
    for (const m of text.matchAll(decl)) {
      const lines = firstLines(text, m.index ?? 0, 40);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i] ?? "";
        if (pyStrip(line) === "{" || (i > 0 && fnLine.test(line))) break;
        if (pyRstrip(line).endsWith(";")) {
          if (ensures.test(lines.slice(0, i + 1).join("\n"))) return true;
          break;
        }
      }
    }
  }
  const thm = new RegExp(`${BOL}${SPACE}*(abbrev |unfoldable )?pub ${esc(name)}(${SPACE}|${EOL}|\\{)`, "u");
  // What a reject law fixture states is refused, so it proves nothing (law_fixtures.ts, #843).
  const refused = (p: string) => /(^|\/)fixtures\/reject\/[^/]*$/u.test(p);
  return repo.crateFiles(crate, [".antt"]).some((p) => !refused(p) && thm.test(repo.text(p)));
}

/** The first `n` lines of `text` from `start`, as Python's `text[start:].split("\n")[:n]`. */
function firstLines(text: string, start: number, n: number): string[] {
  const out: string[] = [];
  let at = start;
  while (out.length < n) {
    const end = text.indexOf("\n", at);
    if (end < 0) {
      out.push(text.slice(at));
      break;
    }
    out.push(text.slice(at, end));
    at = end + 1;
  }
  return out;
}

/**
 * Whether a check named in a `checked` row exists: a test function in the crate or `tests/`, a difftest
 * operation, or a script that is run: one of `tools/`, or an `sh_test`'s.
 */
export function checkExists(repo: Repo, crate: string | null, name: string): boolean {
  if (name.startsWith("tools/")) return isFile(join(repo.root, name));
  if (name.endsWith(".sh")) {
    const script = join(repo.root, name);
    const build = join(script, "..", "BUILD.bazel");
    const base = script.slice(script.lastIndexOf("/") + 1);
    const rule = new RegExp(`${BOL}sh_test\\((.*?)${BOL}\\)`, "gsu");
    const rules = isFile(build) ? [...readText(build).matchAll(rule)].map((m) => m[1] ?? "") : [];
    return isFile(script) && rules.some((r) => r.includes(`"${base}"`));
  }
  const m = new RegExp(`^difftest ([^${SPACE.slice(1, -1)}]+) ([^${SPACE.slice(1, -1)}]+)$`, "u").exec(name);
  if (m) {
    // The crate's module of difftest's operations (#1768, #1971): the operation is named in its CRATE.
    const tsModule = join(repo.root, "tools", "typescript", "lib", "difftest_gens", `${m[1] ?? ""}.ts`);
    const ts = isFile(tsModule) ? readText(tsModule) : "";
    const tsAt = ts.indexOf("\nexport const CRATE");
    return tsAt >= 0 && new RegExp(`\\n\\s+(?:${esc(m[2] ?? "")}|"${esc(m[2] ?? "")}"): \\[`, "u").test(ts.slice(tsAt));
  }
  const fn = new RegExp(`${B}fn ${esc(name)}${B}`, "u");
  const places = crate !== null ? [...repo.crateFiles(crate, [".rt"])] : [];
  places.push(...walk(join(repo.root, "tests"), ".rt"));
  return places.some((p) => fn.test(repo.text(p)));
}

/**
 * What a crate's ledger lacks of its marks' claim (#1096; docs/CRATES.md, "Marks"): a row `CRATE.marks`
 * whose status is `proved: `marks``, checked against the root, or `open: #N` while the root lacks a
 * mark. Without it the stack's claims can't rest on the crate's marks, and the id can't be taken by
 * another claim (`syntax.marks` once named the parser's good marks).
 */
export function marksProblems(shown: string, crate: string, claims: Claim[]): string[] {
  const id = `${crate}.marks`;
  const row = claims.find((c) => c.id === id);
  if (row === undefined) return [`${shown}: no \`${id}\` row: a crate's ledger claims its marks, \`proved: \`marks\`\` (docs/CRATES.md, Marks)`];
  if (row.level === "open" || (row.level === "proved" && row.name === "marks")) return [];
  return [`${row.where}: \`${id}\` is the crate's marks: \`proved: \`marks\`\`, or \`open: #N\` while its root lacks one, not \`${row.status}\``];
}

/** All claims, by id, and the errors found in reading and checking them. */
export function load(repo: Repo, paths?: [string, string | null][]): { claims: Map<string, Claim>; errors: string[] } {
  const claims = new Map<string, Claim>();
  const errors: string[] = [];
  for (const [path, crate] of paths ?? repo.ledgers()) {
    const found = parseLedger(repo.shown(path), universal(readFileSync(path, "utf8")));
    errors.push(...found.errors);
    for (const c of found.claims) {
      const had = claims.get(c.id);
      if (had !== undefined) {
        errors.push(`${c.where}: \`${c.id}\` is also at ${had.where}`);
        continue;
      }
      if (crate !== null && !c.id.startsWith(crate + ".")) errors.push(`${c.where}: \`${c.id}\` isn't the crate's (\`${crate}.…\`)`);
      if (c.level === "composed" && crate !== null) errors.push(`${c.where}: \`composed\` is for docs/PROOFS.md's claims`);
      if ((c.level === "proved" || c.level === "assuming") && crate !== null && !theoremExists(repo, crate, c.name ?? "")) {
        errors.push(`${c.where}: \`${c.name}\` is no function with an \`ensures\` and no public theorem of ${crate}`);
      }
      if (c.level === "checked" && !checkExists(repo, crate, c.name ?? "")) {
        errors.push(`${c.where}: \`${c.name}\` is no test function and no difftest operation`);
      }
      claims.set(c.id, c);
    }
    if (crate !== null && (found.claims.length > 0 || found.errors.length === 0)) errors.push(...marksProblems(repo.shown(path), crate, found.claims));
  }
  for (const c of claims.values()) {
    for (const r of c.rests) {
      if (!claims.has(r)) errors.push(`${c.where}: it rests on \`${r}\`, which no ledger has`);
    }
    if (c.level === "composed" && c.rests.length === 0) errors.push(`${c.where}: a \`composed\` claim rests on its parts, and names none`);
  }
  return { claims, errors };
}

const weakest = (levels: string[]) => levels.reduce((a, b) => (LEVELS.indexOf(b as never) > LEVELS.indexOf(a as never) ? b : a));

/** Each claim's transitive level: the weakest over it and what it rests on. A cycle is open. */
export function transitive(claims: Map<string, Claim>): Map<string, string> {
  const memo = new Map<string, string>();
  const busy = new Set<string>();
  const go = (cid: string): string => {
    const known = memo.get(cid);
    if (known !== undefined) return known;
    const c = claims.get(cid);
    if (busy.has(cid) || c === undefined) return "open";
    busy.add(cid);
    const levels: string[] = c.level === "composed" ? [] : [c.level];
    for (const r of c.rests) levels.push(go(r));
    busy.delete(cid);
    const level = weakest(levels.length ? levels : ["proved"]);
    memo.set(cid, level);
    return level;
  };
  return new Map([...claims.keys()].map((cid) => [cid, go(cid)]));
}

const byCodePoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function summary(claims: Map<string, Claim>, levels: Map<string, string>): string {
  const lines: string[] = [];
  for (const level of LEVELS) {
    lines.push(`${level}: ${[...claims.keys()].filter((cid) => levels.get(cid) === level).length}`);
  }
  const stack = [...claims.values()].filter((c) => c.where.startsWith("docs/PROOFS.md")).map((c) => c.id);
  for (const cid of stack.sort(byCodePoint)) lines.push(`  ${cid}: ${levels.get(cid)}`);
  return lines.join("\n");
}

export function explain(claims: Map<string, Claim>, levels: Map<string, string>, cid: string, depth = 0, seen = new Set<string>()): string[] {
  const c = claims.get(cid);
  if (c === undefined) return [];
  const out = [`${"  ".repeat(depth)}${cid}: ${c.status} (all under it: ${levels.get(cid)})`];
  if (seen.has(cid)) return out;
  seen.add(cid);
  for (const r of c.rests) {
    if (claims.has(r)) out.push(...explain(claims, levels, r, depth + 1, seen));
    else out.push(`${"  ".repeat(depth + 1)}${r}: missing`);
  }
  return out;
}

/** The public functions with an `ensures` clause in one file's text. */
export function contractNames(text: string): string[] {
  const contract = new RegExp(`${B}pub fn ([A-Za-z_][A-Za-z0-9_]*)${B}(.*?)\\n[ \\t]*\\{[ \\t]*\\n`, "gsu");
  const fnSplit = new RegExp(`${B}fn `, "u");
  const ensures = new RegExp(`${B}ensures${B}`, "u");
  const out: string[] = [];
  for (const m of text.matchAll(contract)) {
    const signature = (m[2] ?? "").split(fnSplit)[0] ?? "";
    if (ensures.test(signature)) out.push(m[1] ?? "");
  }
  return out;
}

/** Whether a file under a crate (its path relative to the crate) holds contracts a ledger tracks: not tests, not a driver. */
export function counted(rel: string): boolean {
  const parts = rel.split("/");
  return !(parts.includes("tests") || (parts.at(-1) ?? "").endsWith("_tests.rt") || parts[0] === "driver");
}

/** The crate's public functions with an `ensures` clause, outside tests: [name, file relative to the root]. */
export function contracts(repo: Repo, crate: string): [string, string][] {
  const out: [string, string][] = [];
  const base = repo.base(crate);
  for (const path of repo.crateFiles(crate, [".rt"])) {
    if (counted(relative(base, path))) {
      for (const n of contractNames(repo.text(path))) out.push([n, relative(repo.root, path)]);
    }
  }
  return out;
}

const SPLIT = new RegExp(`${SPACE}+`, "u");

/** The names of the crate's contracts at the git revision `rev`. */
export function contractsAt(repo: Repo, rev: string, crate: string): Set<string> {
  const git = (...args: string[]) => universal(spawnSync("git", ["-C", repo.root, ...args], { encoding: "utf8", maxBuffer: 1 << 30 }).stdout ?? "");
  const names = new Set<string>();
  const rel = repo.rel(crate);
  for (const f of pyStrip(git("ls-tree", "-r", "--name-only", rev, rel)).split(SPLIT)) {
    if (f === "" || !f.endsWith(".rt")) continue;
    if (counted(f.slice(rel.length + 1))) {
      for (const n of contractNames(git("show", `${rev}:${f}`))) names.add(n);
    }
  }
  return names;
}

/**
 * For each crate with a ledger, the contracts that no row of it names; with `since`, only those the
 * crate didn't have at that revision.
 */
export function missing(repo: Repo, since?: string): [string, string, string][] {
  const out: [string, string, string][] = [];
  for (const [path, crate] of repo.ledgers()) {
    if (crate === null) continue;
    const cited = new Set(ticked(readText(path)));
    for (const c of [...cited]) cited.add(c.split("::").at(-1) ?? "");
    const old = since ? contractsAt(repo, since, crate) : new Set<string>();
    for (const [name, where] of contracts(repo, crate)) {
      if (!cited.has(name) && !old.has(name)) out.push([crate, name, where]);
    }
  }
  return out;
}

const USAGE = "usage: proof_ledger.ts [-h] [--claim CLAIM] [--missing] [--since SINCE]";
const HELP = `${USAGE}

Proof ledgers (#369): what each crate claims, how each claim stands, and what
it rests on.

options:
  -h, --help     show this help message and exit
  --claim CLAIM  print one claim and what it rests on
  --missing      list the contracts no ledger row cites
  --since SINCE  with --missing, only the contracts added since this git
                 revision`;

interface Args {
  claim?: string;
  missing: boolean;
  since?: string;
}

/** The command line, as argparse reads it: `--opt VALUE`, `--opt=VALUE`, and unique prefixes. */
export function parseArgs(argv: string[]): Args | string {
  const args: Args = { missing: false };
  const options = ["--help", "--claim", "--missing", "--since"];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    if (a === "-h") return "help";
    const eq = a.indexOf("=");
    const flag = a.startsWith("--") && eq >= 0 ? a.slice(0, eq) : a;
    const hits = a.startsWith("--") ? options.filter((o) => o.startsWith(flag)) : [];
    const opt = hits.includes(flag) ? flag : hits.length === 1 ? hits[0] : undefined;
    if (hits.length > 1 && opt === undefined) return `ambiguous option: ${flag} could match ${hits.join(", ")}`;
    if (opt === undefined) return `unrecognized arguments: ${argv.slice(i).join(" ")}`;
    if (opt === "--help") return "help";
    if (opt === "--missing") {
      if (eq >= 0) return `argument --missing: ignored explicit argument '${a.slice(eq + 1)}'`;
      args.missing = true;
      continue;
    }
    let value: string | undefined;
    if (eq >= 0) value = a.slice(eq + 1);
    else {
      value = argv[i + 1];
      if (value === undefined || (value.startsWith("-") && value !== "-")) return `argument ${opt}: expected one argument`;
      i++;
    }
    if (opt === "--claim") args.claim = value;
    else args.since = value;
  }
  return args;
}

// Output goes through console.log and console.error, which wait for a pipe to take it: with
// process.stdout.write, process.exit can cut a long output short when a pipe reads it.
export function main(argv: string[]): number {
  const args = parseArgs(argv);
  if (args === "help") {
    console.log(HELP);
    return 0;
  }
  if (typeof args === "string") {
    console.error(`${USAGE}\nproof_ledger.ts: error: ${args}`);
    return 2;
  }
  const repo = new Repo();
  if (args.missing) {
    const found = missing(repo, args.since);
    const out = found.map(([crate, name, where]) => `${crate}: \`${name}\` (${where}) has a contract and no ledger row\n`);
    console.log(`${out.join("")}${found.length} contracts without a ledger row`);
    return 0;
  }
  const { claims, errors } = load(repo);
  for (const e of errors) console.error(`error: ${e}`);
  const levels = transitive(claims);
  if (args.claim) {
    if (!claims.has(args.claim)) {
      console.error(`error: no claim \`${args.claim}\``);
      return 1;
    }
    console.log(explain(claims, levels, args.claim).join("\n"));
  } else {
    console.log(`${claims.size} claims in ${repo.ledgers().length} ledgers\n${summary(claims, levels)}`);
  }
  return errors.length ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

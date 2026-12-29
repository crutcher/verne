#!/usr/bin/env bun
/**
 * One named item of a file, or a file's outline, instead of the whole file (#3448, lever 5: read
 * discipline). Reading a file whole to find one function was about 29% of agents' context spend on
 * 2026-12-28 (`pool_report.ts`, context by source): every later call re-reads what an early call printed.
 *
 *     bun tools/typescript/src/show.ts NAME...                  each item, with its `file:first-last` range
 *     bun tools/typescript/src/show.ts NAME... --in PATH        only items of PATH (a file or a directory)
 *     bun tools/typescript/src/show.ts --outline FILE...        each file's items: line ranges and first lines
 *                                                               (signatures), no bodies
 *     options: --all (every item a name matches, not a list of them), -n (number the lines)
 *
 * The items: a Rattle (or Rust) fn, struct, enum, const, static, type, trait, mod or impl, with an impl's,
 * trait's or mod's items as `Owner::name`; an AnTT declaration (definition, lemma, abbrev, data, record,
 * ruleset; a constructor by its own name); a TypeScript function, class, interface, type, enum or const,
 * with a class's methods as `Class.name`; a Python def or class, with methods as `Class.name`; a Markdown
 * heading, by its text. An item's range takes in the comments, attributes and decorators just above it.
 *
 * A NAME is an item's full name, or its last part (`to_text` for `Nat::to_text`). A full name that
 * matches wins over last parts. When a name matches more than one item, show.ts lists them and exits 2
 * (`--all` prints them all); when it matches none, it says so and exits 1. Without `--in` it searches the
 * repository's tracked files (`git grep`), so a lookup is quick and reads no build output. For where a
 * name is used, its specs, goals and proofs, use `where.ts`. Tests: `show.test.ts`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, isAbsolute, join, relative, resolve } from "node:path";
import { anttNames } from "./symbol_index.ts";
import { ROOT, splitLines } from "../lib/toolkit.ts";

const USAGE = "usage: bun tools/typescript/src/show.ts NAME... [--in PATH] [--all] [-n] | --outline FILE...";

/** An item: `first` takes in the comments above it, `sig` is its own first line; all 1-based. */
export type Item = { name: string; kind: string; first: number; sig: number; last: number };

type Lang = "rattle" | "antt" | "ts" | "py" | "md";
const LANGS: Record<string, Lang> = {
  ".rt": "rattle", ".rs": "rattle", ".antt": "antt", ".ts": "ts", ".tsx": "ts", ".js": "ts", ".mjs": "ts",
  ".py": "py", ".md": "md",
};
export const langOf = (path: string): Lang | undefined => LANGS[extname(path)];

const indentOf = (line: string) => line.length - line.trimStart().length;
const blank = (line: string | undefined) => !line?.trim();

/** Lines that belong to the item below them: doc comments, comments, attributes and decorators. */
const ABOVE: Record<Lang, RegExp> = {
  rattle: /^\s*(\/\/|#!?\[)/u,
  ts: /^\s*(\/\/|\/\*|\*|@)/u,
  py: /^\s*(#|@)/u,
  antt: /^\s*--(?! (?:-{3,}|─{2,}|#{1,4}) )/u,
  md: /^(?!)/u,
};

function firstLine(lines: string[], sig: number, lang: Lang): number {
  let first = sig;
  while (first > 1 && ABOVE[lang].test(lines[first - 2] ?? "")) first--;
  return first;
}

/**
 * The last line (1-based) of a brace or indentation item whose first line is `k` (0-based) at `indent`:
 * a line that ends with `;`, `}` or `,` and opens nothing is the whole item; else deeper lines and a
 * closing or reopening line at its indent (`}`, `) -> T {`, `{`, `where`) belong to it, and the first
 * other line at its indent or less ends it.
 */
export function braceLast(lines: string[], k: number, indent: number): number {
  const head = (lines[k] ?? "").trimEnd();
  const net = [...head].reduce((n, c) => n + ("{([".includes(c) ? 1 : ")]}".includes(c) ? -1 : 0), 0);
  if (net <= 0 && /[;},]$/u.test(head)) return k + 1;
  let last = k;
  for (let j = k + 1; j < lines.length; j++) {
    const line = lines[j] ?? "";
    const body = line.trim();
    if (!body) continue;
    const at = indentOf(line);
    if (at > indent) last = j;
    else if (at < indent) break;
    else if (/^[}\])]/u.test(body)) {
      last = j;
      if (/^[}\])]+[;,]?$/u.test(body)) break;
    } else if (/^(\{|where\b)/u.test(body)) last = j;
    else break;
  }
  return last + 1;
}

type Raw = { name: string; kind: string; sig: number; indent: number; container: boolean };

const W = String.raw`[\p{L}\p{N}_]`;
const RT_ITEM = new RegExp(
  String.raw`^(\s*)(?:pub(?:\([^)]*\))? )?(?:unsafe )?(?:const )?(?:async )?(fn|struct|enum|const|static|type|trait|mod|union|macro_rules!)\s+(${W}+)`,
  "u",
);
const RT_IMPL = /^(\s*)(?:unsafe )?impl\b(?:<[^{]*?>)?\s+([^{]*?)\s*(?:where\b.*)?\{?\s*$/u;
const TS_ITEM =
  /^()(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(function\*?|class|interface|type|enum|const|let|var|namespace)\s+([\p{L}\p{N}_$]+)/u;
const TS_METHOD =
  /^(\s+)(?:(?:public|private|protected|static|readonly|async|get|set|override)\s+)*\*?(?!(?:if|for|while|switch|return|catch|function|new|await|typeof)\b)([\p{L}\p{N}_$]+)\s*(?:<[^>]*>)?\(/u;
const PY_ITEM = /^(\s*)(?:async\s+)?(def|class)\s+(\w+)/u;

/** An impl's name: `impl T`, or `impl Trait for T`, without generic arguments; its items go by `T`. */
function implName(head: string): { name: string; owner: string } {
  const strip = (s: string) => s.replace(/<.*>/u, "").trim();
  const [tr, ty] = head.includes(" for ") ? head.split(" for ", 2) : [undefined, head];
  const owner = strip(ty ?? "");
  return { name: tr ? `impl ${strip(tr)} for ${owner}` : `impl ${owner}`, owner };
}

function rawItems(lines: string[], lang: Lang): Raw[] {
  const out: Raw[] = [];
  lines.forEach((line, k) => {
    let m: RegExpExecArray | null;
    if (lang === "rattle") {
      if ((m = RT_IMPL.exec(line)) && m[2]) {
        const { name } = implName(m[2]);
        out.push({ name, kind: "impl", sig: k + 1, indent: (m[1] ?? "").length, container: true });
      } else if ((m = RT_ITEM.exec(line))) {
        const kind = m[2] ?? "";
        out.push({ name: m[3] ?? "", kind, sig: k + 1, indent: (m[1] ?? "").length, container: kind === "trait" || kind === "mod" });
      }
    } else if (lang === "ts") {
      if ((m = TS_ITEM.exec(line))) {
        const kind = (m[2] ?? "").replace("*", "");
        out.push({ name: m[3] ?? "", kind, sig: k + 1, indent: 0, container: kind === "class" || kind === "namespace" });
      } else if ((m = TS_METHOD.exec(line)) && !/[;,]\s*$/u.test(line)) {
        out.push({ name: m[2] ?? "", kind: "method", sig: k + 1, indent: (m[1] ?? "").length, container: false });
      }
    } else if (lang === "py" && (m = PY_ITEM.exec(line))) {
      out.push({ name: m[3] ?? "", kind: m[2] ?? "", sig: k + 1, indent: (m[1] ?? "").length, container: m[2] === "class" });
    }
  });
  return out;
}

/** Keep the items at the top, and those directly inside a container, named `Owner::name` or `Class.name`. */
function nest(lines: string[], raws: Raw[], lang: Lang): Item[] {
  const sep = lang === "rattle" ? "::" : ".";
  const out: Item[] = [];
  const open: { item: Item; raw: Raw; owner: string }[] = [];
  for (const raw of raws) {
    while (open.length && (open[open.length - 1]?.item.last ?? 0) < raw.sig) open.pop();
    const top = open[open.length - 1];
    if (top ? !top.raw.container || raw.indent <= top.raw.indent : raw.indent !== 0) continue;
    if (raw.kind === "method" && top?.raw.kind !== "class") continue;
    const last = braceLast(lines, raw.sig - 1, raw.indent);
    const name = top ? `${top.owner}${sep}${raw.name}` : raw.name;
    const item = { name, kind: raw.kind, first: firstLine(lines, raw.sig, lang), sig: raw.sig, last };
    out.push(item);
    const owner = raw.kind === "impl" ? implName((RT_IMPL.exec(lines[raw.sig - 1] ?? "") ?? [])[2] ?? "").owner : name;
    open.push({ item, raw, owner: top && raw.kind === "impl" ? `${top.owner}${sep}${owner}` : owner });
  }
  return out;
}

/** An AnTT declaration runs to the next one at its indent or less, without the blank and comment lines before it. */
function anttItems(lines: string[]): Item[] {
  const names = anttNames(lines).map((n) => ({ ...n, indent: indentOf(lines[n.line - 1] ?? "") }));
  return names.map((n, i) => {
    let bound = lines.length;
    for (const later of names.slice(i + 1)) {
      if (later.indent <= n.indent) {
        bound = later.line - 1;
        break;
      }
    }
    for (let l = n.line + 1; l <= bound; l++) {
      if (!blank(lines[l - 1]) && indentOf(lines[l - 1] ?? "") < n.indent) {
        bound = l - 1;
        break;
      }
    }
    while (bound > n.line && (blank(lines[bound - 1]) || /^\s*--/u.test(lines[bound - 1] ?? ""))) bound--;
    const kind = n.how.startsWith("constructor") ? "constructor" : n.how;
    return { name: n.name, kind, first: firstLine(lines, n.line, "antt"), sig: n.line, last: bound };
  });
}

/** A Markdown heading runs to the next heading of its level or higher, outside code fences. */
function mdItems(lines: string[]): Item[] {
  const heads: { name: string; level: number; line: number }[] = [];
  let fenced = false;
  lines.forEach((line, k) => {
    if (/^\s*(```|~~~)/u.test(line)) fenced = !fenced;
    const m = fenced ? null : /^(#{1,6})\s+(.*?)\s*#*\s*$/u.exec(line);
    if (m) heads.push({ name: m[2] ?? "", level: (m[1] ?? "").length, line: k + 1 });
  });
  return heads.map((h, i) => {
    let bound = heads.slice(i + 1).find((x) => x.level <= h.level)?.line ?? lines.length + 1;
    bound--;
    while (bound > h.line && blank(lines[bound - 1])) bound--;
    return { name: h.name, kind: `h${h.level}`, first: h.line, sig: h.line, last: bound };
  });
}

/** A file's items, in line order. */
export function items(path: string, text: string): Item[] {
  const lang = langOf(path);
  const lines = splitLines(text);
  if (lang === "antt") return anttItems(lines);
  if (lang === "md") return mdItems(lines);
  if (lang) return nest(lines, rawItems(lines, lang), lang);
  return [];
}

/** Whether `name` names `item`: its full name, or its last part. */
export const fullMatch = (item: Item, name: string) => item.name === name;
export const partMatch = (item: Item, name: string) =>
  item.name === name || item.name.endsWith(`::${name}`) || item.name.endsWith(`.${name}`);

/** The part of a name a file must hold to declare it. */
export function needle(name: string): string {
  if (name.includes("::")) return name.slice(name.lastIndexOf("::") + 2);
  if (/^impl /u.test(name)) return name.split(/\s+/u).pop() ?? name;
  const m = /^[\p{L}\p{N}_$]+\.([\p{L}\p{N}_$]+)$/u.exec(name);
  return m ? (m[1] ?? name) : name;
}

const EXTS = Object.keys(LANGS);

/** The files under `where` (a file, a directory, or the repository) that hold `text`. */
function candidates(text: string, where: string | undefined): string[] {
  if (where && existsSync(where) && statSync(where).isFile()) return [where];
  const r = where
    ? spawnSync("grep", ["-rlF", ...EXTS.map((e) => `--include=*${e}`), "-e", text, where], { encoding: "utf8" })
    : spawnSync("git", ["grep", "-lF", "-e", text, "--", ...EXTS.map((e) => `*${e}`)], { cwd: ROOT, encoding: "utf8" });
  return r.stdout
    .split("\n")
    .filter(Boolean)
    .map((f) => (where ? f : join(ROOT, f)));
}

const shown = (path: string) => {
  const rel = relative(process.cwd(), path);
  return rel.startsWith("..") || isAbsolute(rel) ? path : rel;
};

const CLIP = 120;
const clip = (s: string) => ([...s].length > CLIP ? `${[...s].slice(0, CLIP - 1).join("")}…` : s);

/** A file's outline: one line per item, `first-last` and its first line (indented as in the file). */
export function outline(path: string, text: string): string[] {
  const lines = splitLines(text);
  const found = items(path, text);
  const out = [`==> ${shown(path)} (${lines.length} lines, ${found.length} items) <==`];
  for (const it of found) out.push(`${`${it.sig}-${it.last}`.padEnd(11)} ${clip((lines[it.sig - 1] ?? "").trimEnd())}`);
  return out;
}

/** One item's text, under a `==> file:first-last kind name <==` line. */
export function render(path: string, lines: string[], it: Item, numbered: boolean): string[] {
  const body = lines.slice(it.first - 1, it.last).map((l, i) => (numbered ? `${it.first + i}\t${l}` : l));
  return [`==> ${shown(path)}:${it.first}-${it.last} ${it.kind} ${it.name} <==`, ...body];
}

export type Result = { code: number; out: string[] };

export function run(argv: string[]): Result {
  const names: string[] = [];
  let where: string | undefined;
  let all = false;
  let numbered = false;
  let outlineMode = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    if (a === "--in") where = argv[++i];
    else if (a === "--all") all = true;
    else if (a === "-n") numbered = true;
    else if (a === "--outline") outlineMode = true;
    else if (a === "-h" || a === "--help") return { code: 0, out: [USAGE] };
    else if (a.startsWith("-") && a.length > 1) return { code: 2, out: [`show.ts: unknown option ${a}`, USAGE] };
    else names.push(a);
  }
  if (!names.length || (where !== undefined && !existsSync(where))) {
    return { code: 2, out: [where !== undefined && !existsSync(where) ? `show.ts: no such path ${where}` : USAGE] };
  }
  const out: string[] = [];
  let code = 0;
  if (outlineMode) {
    for (const f of names) {
      const path = resolve(f);
      if (!existsSync(path) || !statSync(path).isFile()) {
        out.push(`show.ts: no such file ${f}`);
        code = 1;
      } else if (!langOf(path)) {
        out.push(`show.ts: no outline for ${f} (known: ${EXTS.join(" ")})`);
        code = 1;
      } else out.push(...outline(path, readFileSync(path, "utf8")));
    }
    return { code, out };
  }
  const cache = new Map<string, { lines: string[]; items: Item[] }>();
  const read = (f: string) => {
    let c = cache.get(f);
    if (!c) {
      const text = readFileSync(f, "utf8");
      c = { lines: splitLines(text), items: items(f, text) };
      cache.set(f, c);
    }
    return c;
  };
  for (const name of names) {
    const hits: [string, Item][] = [];
    for (const f of candidates(needle(name), where)) for (const it of read(f).items) if (partMatch(it, name)) hits.push([f, it]);
    const full = hits.filter(([, it]) => fullMatch(it, name));
    const chosen = full.length ? full : hits;
    if (!chosen.length) {
      out.push(`show.ts: no item named ${name}${where ? ` in ${where}` : ""}`);
      code = Math.max(code, 1);
    } else if (chosen.length > 1 && !all) {
      out.push(`show.ts: ${name} names ${chosen.length} items; give its full name, --in PATH, or --all:`);
      for (const [f, it] of chosen) out.push(`  ${shown(f)}:${it.first}-${it.last} ${it.kind} ${it.name}`);
      code = 2;
    } else for (const [f, it] of chosen) out.push(...render(f, read(f).lines, it, numbered));
  }
  return { code, out };
}

export function main(argv: string[]): number {
  const { code, out } = run(argv);
  process.stdout.write(out.length ? `${out.join("\n")}\n` : "");
  return code;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

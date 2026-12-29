#!/usr/bin/env bun
/**
 * Where a name is, and what hangs off it, in 15 lines or fewer (#2818): look a name up here before
 * grepping for its definition, spec, proofs, goal names or refusal code.
 *
 *     bun tools/typescript/src/where.ts add_limbs            a Rattle fn: its lines, contract, specs, goals and their answers
 *     bun tools/typescript/src/where.ts Nat::to_text         a method, by owner (or `to_text` for every owner)
 *     bun tools/typescript/src/where.ts Trimmed              an AnTT spec, lemma or proof: its definition and a few users
 *     bun tools/typescript/src/where.ts add_limbs-returns-goal   a generated goal: its fn, where it's named, its answer
 *     bun tools/typescript/src/where.ts R1507                a refusal code: its registry row and the sites that raise it
 *     bun tools/typescript/src/where.ts plus  (or '+')       a builtin: its builtins.tsv row, operation, audit class, handlers
 *     bun tools/typescript/src/where.ts NAME --kind K        only one kind: rattle (or fn), antt (or spec, lemma), goal,
 *                                                            refusal, builtin
 *     bun tools/typescript/src/where.ts NAME --crate C       only crate C's hits
 *     bun tools/typescript/src/where.ts NAME --max N         at most N lines (15 by default)
 *
 * It reads the symbol index (`symbol_index.ts`, #166), which rereads only the files whose size or mtime
 * changed, so a lookup takes a fraction of a second and is never stale. A Rattle fn's goals are the ones
 * its crate's `proofs/` name, matched to the fn by Rattle's naming (`m-f` for fn `f` of module `m`,
 * `impl-T-f` for a method of `T`): a goal no proof names yet is open, and `goals.ts` lists those. The
 * refusal registry (`tests/refusals/registry.tsv`) and eval's builtin table (`builtins.tsv`) are read as
 * they are. Users and sites are found by a fixed-string search of `crates/`. When there are more hits
 * than fit, each gets one line, and the last line says how to narrow the lookup. It exits 1 when nothing
 * is found.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { CACHE, index, RATTLE, sources, verneCrates, type GoalAt, type Named, type Sym } from "./symbol_index.ts";
import { ROOT } from "../lib/toolkit.ts";

const USAGE = "usage: bun tools/typescript/src/where.ts NAME [--kind rattle|antt|goal|refusal|builtin] [--crate C] [--max N]";
export const KINDS: Record<string, string> = {
  rattle: "rattle", fn: "rattle", antt: "antt", spec: "antt", lemma: "antt", proof: "antt",
  goal: "goal", refusal: "refusal", builtin: "builtin",
};

/** One hit: its lines, the first of which stands for it when there are too many to print whole. */
type Hit = { kind: string; lines: string[] };

/** Everything a lookup reads: the repository's root, its crates, and the symbol index's cache. */
export type World = { root: string; crates: Map<string, string>; rattle: string; cache: string };
export const defaultWorld = (): World => ({ root: ROOT, crates: verneCrates(), rattle: RATTLE, cache: CACHE });

const clip = (s: string, n = 150) => ([...s].length > n ? `${[...s].slice(0, n - 1).join("")}…` : s);
const NAMECHAR = /[\p{L}\p{N}_'?!-]/u;

/** Whether `name` occurs in `line` as a whole AnTT or Rattle name (a `.` or `::` before it is fine). */
export function mentions(line: string, name: string): boolean {
  for (let i = line.indexOf(name); i >= 0; i = line.indexOf(name, i + 1)) {
    const before = line[i - 1];
    const after = line[i + name.length];
    if ((before === undefined || !NAMECHAR.test(before)) && (after === undefined || !NAMECHAR.test(after))) return true;
  }
  return false;
}

/** Every line of `crates/`' `.antt` and `.rt` files that has `text`, as `[file, line, text]`, by file and line: grep goes in the disk's order. */
function search(w: World, text: string): [string, number, string][] {
  const r = spawnSync("grep", ["-rnF", "--include=*.antt", "--include=*.rt", "-e", text, "crates"], {
    cwd: w.root,
    encoding: "utf8",
    maxBuffer: 1 << 26,
  });
  const out: [string, number, string][] = [];
  for (const l of (r.stdout ?? "").split("\n")) {
    const m = /^([^:]+):(\d+):(.*)$/.exec(l);
    if (m) out.push([m[1] ?? "", Number(m[2]), m[3] ?? ""]);
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
}

/** The goal-name prefix Rattle gives fn `n` (`m-f`, `impl-T-f`, `m-impl-T-f`), from its file's place under `src/`. */
export function goalPrefix(n: Named, crateDir: string): string {
  const parts = relative(join(crateDir, "src"), n.file).replace(/\.rt$/, "").split("/").filter((p) => p !== "lib" && p !== "mod");
  const [owner, fn] = n.name.includes("::") ? n.name.split("::") : [undefined, n.name];
  if (owner !== undefined) parts.push(n.scope === "impl" ? `impl-${owner}` : owner);
  parts.push(fn ?? "");
  return parts.join("-");
}

type Index = ReturnType<typeof index>;

/** The fn of `library` each goal belongs to: the longest fn prefix it starts with. */
function goalsOf(ix: Index, w: World, library: string): Map<string, { fn: Named; goals: GoalAt[] }> {
  const dir = w.crates.get(library) ?? "";
  const fns = ix.names.filter((n) => n.library === library && n.part === "src" && n.end !== undefined);
  const byPrefix = new Map(fns.map((f) => [goalPrefix(f, dir), f]));
  const out = new Map<string, { fn: Named; goals: GoalAt[] }>();
  const seen = new Set<string>();
  for (const g of ix.goals) {
    if (g.library !== library || seen.has(g.goal)) continue;
    seen.add(g.goal);
    const parts = g.goal.split("-");
    for (let k = parts.length - 2; k > 0; k--) {
      const p = parts.slice(0, k).join("-");
      const f = byPrefix.get(p);
      if (!f) continue;
      const slot = out.get(p) ?? { fn: f, goals: [] };
      slot.goals.push(g);
      out.set(p, slot);
      break;
    }
  }
  return out;
}

/** Where a goal is answered: a proof named the goal without `-goal`, in the crate's `proofs/`. */
function answerOf(ix: Index, library: string, goal: string): Named | undefined {
  const name = goal.replace(/-goal$/, "");
  return ix.names.find((n) => n.library === library && n.part === "proofs" && n.name === name);
}

const at = (w: World, file: string, line: number, end?: number) =>
  `${relative(w.root, file)}:${line}${end !== undefined && end !== line ? `-${end}` : ""}`;

function rattleHit(ix: Index, w: World, n: Named, goals: Map<string, Map<string, { fn: Named; goals: GoalAt[] }>>): Hit {
  const lines = [`${n.how} ${n.name}  [${n.library}]  ${at(w, n.file, n.line, n.end)}`];
  for (const c of n.clauses ?? []) lines.push(`  ${clip(c)}`);
  if (n.end === undefined) return { kind: "rattle", lines };
  // The specs its contract names: a crate spec or lemma named in a clause.
  const said = new Set<string>();
  for (const c of n.clauses ?? []) for (const m of c.matchAll(/(?:\.|\b)([\p{L}_][\p{L}\p{N}_'-]*)/gu)) said.add(m[1] ?? "");
  const specs = ix.names.filter((s) => s.library === n.library && (s.part === "specs" || s.part === "lemmas") && said.has(s.name) && !s.file.endsWith(".rt"));
  if (specs.length) lines.push(`  specs: ${specs.slice(0, 4).map((s) => `${s.name} ${at(w, s.file, s.line)}`).join(", ")}`);
  if (!goals.has(n.library)) goals.set(n.library, goalsOf(ix, w, n.library));
  const prefix = goalPrefix(n, w.crates.get(n.library) ?? "");
  const mine = goals.get(n.library)?.get(prefix)?.goals ?? [];
  if (mine.length === 0) {
    lines.push(`  goals: none named in proofs/ (prefix ${prefix}-); open ones: bun tools/typescript/src/goals.ts //CRATE --only ${n.name.split("::").at(-1)}`);
  } else {
    const shown = mine.slice(0, 6).map((g) => {
      const a = answerOf(ix, n.library, g.goal);
      return `${g.goal.slice(prefix.length + 1)} → ${a ? at(w, a.file, a.line) : "unanswered"}`;
    });
    lines.push(`  goals (${prefix}-…-goal, ${mine.length}): ${shown.join("; ")}${mine.length > 6 ? `; +${mine.length - 6} more` : ""}`);
  }
  const inv = ix.names.find((x) => x.library === n.library && x.part === "proofs" && x.name === prefix && x.file.endsWith("Invariants.antt"));
  if (inv) lines.push(`  loop invariants: ${at(w, inv.file, inv.line)}`);
  return { kind: "rattle", lines };
}

function anttHits(ix: Index, w: World, hits: Named[]): Hit[] {
  if (!hits.length) return [];
  const name = hits[0]?.name ?? "";
  // Not a user: a definition of the name (of any kind), or one of its defining equations (`name x = ..`).
  const defs = new Set(ix.names.filter((n) => n.name === name).map((h) => `${h.file}:${h.line}`));
  const defFiles = new Set(hits.map((h) => h.file));
  const users = search(w, name).filter(
    ([f, l, t]) => mentions(t, name) && !defs.has(`${join(w.root, f)}:${l}`) && !(defFiles.has(join(w.root, f)) && t.trimStart().startsWith(`${name} `)),
  );
  const files = new Set(users.map(([f]) => f));
  // Uses before imports: an import says less about how a name is used.
  const ranked = [...users.filter(([, , t]) => !/^\s*(from |use )/.test(t)), ...users.filter(([, , t]) => /^\s*(from |use )/.test(t))];
  const out = hits.map((h): Hit => {
    const sym: Sym | undefined = ix.symbols.find((s) => s.file === h.file && s.line === h.line);
    const lines = [`${h.how} ${h.name}  [${h.library}${h.part ? ` ${h.part}` : ""}]  ${at(w, h.file, h.line)}  (${h.module})`];
    if (sym) lines.push(`  : ${clip(sym.signature)}`);
    else {
      const text = readFileSync(h.file, "utf8").split("\n")[h.line - 1] ?? "";
      lines.push(`  ${clip(text.trim())}`);
    }
    if (sym?.summary) lines.push(`  -- ${clip(sym.summary)}`);
    return { kind: "antt", lines };
  });
  const last = out[out.length - 1];
  if (last && users.length) {
    last.lines.push(`  users (${users.length} lines in ${files.size} files, by text): ${ranked.slice(0, 4).map(([f, l]) => `${f}:${l}`).join(", ")}`);
  }
  return out;
}

function goalHits(ix: Index, w: World, q: string): Hit[] {
  const named = ix.goals.filter((g) => g.goal === q);
  const libs = [...new Set(named.map((g) => g.library))];
  return libs.map((lib) => {
    const where = named.filter((g) => g.library === lib);
    const owner = [...goalsOf(ix, w, lib).values()].find((s) => s.goals.some((g) => g.goal === q))?.fn;
    const a = answerOf(ix, lib, q);
    const lines = [`goal ${q}  [${lib}]`];
    if (owner) lines.push(`  of ${owner.how} ${owner.name}  ${at(w, owner.file, owner.line, owner.end)}`);
    lines.push(`  named at ${where.slice(0, 3).map((g) => at(w, g.file, g.line)).join(", ")}`);
    lines.push(`  answered ${a ? `by ${a.name} at ${at(w, a.file, a.line)}` : "nowhere yet"}`);
    return { kind: "goal", lines };
  });
}

/** The refusal registry's rows: code → its fields. */
function refusalHits(w: World, q: string): Hit[] {
  const path = join(w.root, "tests/refusals/registry.tsv");
  if (!existsSync(path)) return [];
  const code = /^R?(\d+)$/.exec(q)?.[1];
  const rows = readFileSync(path, "utf8").split("\n").map((l, i) => ({ f: l.split("\t"), line: i + 1 })).slice(1);
  const hit = rows.filter(({ f }) => (code !== undefined && f[0] === code) || f[1] === q);
  return hit.map(({ f, line }) => {
    const [n, name, crate, fn, issues, what] = f;
    const lines = [`refusal R${n} ${name}  [${crate}] ${fn}  ${issues}  tests/refusals/registry.tsv:${line}`, `  ${clip(what ?? "")}`];
    const sites = search(w, `Refused(${n})`).filter(([, , t]) => mentions(t.replace(/Refused\(/g, "Refused( "), `${n})`) || t.includes(`Refused(${n})`));
    const main = sites.filter(([f]) => !/_tests?\.rt$|\/tests?\//.test(f));
    const tests = sites.length - main.length;
    lines.push(`  raised at ${main.slice(0, 4).map(([f, l]) => `${f}:${l}`).join(", ") || "no site"}${main.length > 4 ? ` +${main.length - 4}` : ""}; ${tests} in tests`);
    return { kind: "refusal", lines };
  });
}

/** eval's builtin table's rows named `q` (by key or name). */
function builtinHits(w: World, q: string): Hit[] {
  const path = join(w.root, "crates/verne/eval/builtins.tsv");
  if (!existsSync(path)) return [];
  const rows = readFileSync(path, "utf8").split("\n").map((l, i) => ({ f: l.split("\t"), line: i + 1 })).slice(1).filter(({ f }) => f.length >= 8);
  // An operation's number is its row's place among the `op` rows (from 1), or among the intrinsics (from 1000).
  const ops = new Map<string, number>();
  let op = 0;
  let intr = 1000;
  for (const { f } of rows) {
    if (f[2] === "op") ops.set(f[0] ?? "", ++op);
    if (f[2] === "intrinsic") ops.set(f[0] ?? "", intr++);
  }
  const audit = join(w.root, "crates/verne/eval/builtins_audit.tsv");
  const classes = new Map(
    (existsSync(audit) ? readFileSync(audit, "utf8").split("\n").slice(1) : []).map((l) => l.split("\t")).map((f) => [f[0] ?? "", f] as const),
  );
  return rows
    .filter(({ f }) => f[0] === q || f[1] === q || `Core.Intrinsics.${f[1]}` === q)
    .map(({ f, line }) => {
      const [key, name, kind, prints, nothrow, min, max, flags] = f;
      const target = kind?.startsWith("=") ? kind.slice(1) : (key ?? "");
      const n = ops.get(target);
      const constName = `OP_${target.toUpperCase()}`;
      const lines = [`builtin ${key} ${JSON.stringify(name)}  ${kind}  crates/verne/eval/builtins.tsv:${line}`];
      lines.push(`  op ${n ?? "?"} (ops::${constName}); args ${min}..${max}; prints ${prints}; nothrow ${nothrow}; flags ${flags}`);
      const a = classes.get(key ?? "");
      if (a) lines.push(`  ${a[2]} (rc1: ${a[3]})${a[7] && a[7] !== "-" ? `: ${clip(a[7], 100)}` : ""}`);
      const sites = n === undefined ? [] : search(w, `== ${n}`).concat(search(w, constName));
      const handlers = sites.filter(
        ([file, , t]) =>
          file.startsWith("crates/verne/eval/src/") && !file.endsWith("/ops.rt") &&
          (new RegExp(`\\b(o|op) == ${n}\\b`).test(t) || mentions(t, constName)),
      );
      const uniq = [...new Map(handlers.map((h) => [`${h[0]}:${h[1]}`, h])).values()];
      lines.push(`  handled at ${uniq.slice(0, 4).map(([file, l]) => `${file}:${l}`).join(", ") || "no `o == N` site in eval/src"}${uniq.length > 4 ? ` +${uniq.length - 4}` : ""}`);
      return { kind: "builtin", lines };
    });
}

/** The hits for `q`, best first. */
export function lookup(q: string, opts: { kind?: string; crate?: string } = {}, w: World = defaultWorld()): Hit[] {
  const kind = opts.kind;
  const want = (k: string) => kind === undefined || kind === k;
  const out: Hit[] = [];
  const needIndex = want("rattle") || want("antt") || want("goal");
  const ix = needIndex ? index(sources(w.rattle, w.crates), w.cache) : undefined;
  const inCrate = (n: { library: string }) => opts.crate === undefined || n.library === opts.crate;
  if (ix && want("goal") && q.endsWith("-goal")) out.push(...goalHits(ix, w, q).filter((h) => !opts.crate || h.lines[0]?.includes(`[${opts.crate}]`)));
  if (ix && want("rattle")) {
    const goals = new Map<string, Map<string, { fn: Named; goals: GoalAt[] }>>();
    const fns = ix.names.filter((n) => n.file.endsWith(".rt") && inCrate(n) && (n.name === q || n.name.endsWith(`::${q}`)));
    // A crate's own code before its tests.
    fns.sort((a, b) => Number(/_tests?\.rt$/.test(a.file)) - Number(/_tests?\.rt$/.test(b.file)));
    out.push(...fns.map((n) => rattleHit(ix, w, n, goals)));
  }
  if (ix && want("antt")) {
    const decls = ix.names.filter((n) => n.file.endsWith(".antt") && inCrate(n) && n.name === q);
    // A crate's specs and lemmas, then its proofs, then AnTT's and Rattle's libraries.
    const rank = (n: Named) => (n.part === "specs" || n.part === "lemmas" ? 0 : n.part === "proofs" ? 1 : 2);
    decls.sort((a, b) => rank(a) - rank(b));
    out.push(...anttHits(ix, w, decls));
  }
  if (want("builtin") && (!opts.crate || opts.crate === "eval")) out.push(...builtinHits(w, q));
  if (want("refusal")) out.push(...refusalHits(w, q).filter((h) => !opts.crate || h.lines[0]?.includes(`[${opts.crate}]`)));
  return out;
}

/** The lines to print for `hits`, at most `max`: whole hits if they fit, else one line each. */
export function render(hits: Hit[], max: number): string[] {
  const whole = hits.flatMap((h) => h.lines);
  if (whole.length <= max) return whole;
  if (hits.length === 1) return [...whole.slice(0, max - 1), `… ${whole.length - max + 1} more lines (--max ${whole.length})`];
  const kinds = [...new Set(hits.map((h) => h.kind))];
  const room = max - 1;
  const out = hits.slice(0, room).map((h) => h.lines[0] ?? "");
  const more = hits.length > room ? `${hits.length - room} more hits; ` : "";
  out.push(`${more}${hits.length} hits (${kinds.join(", ")}), one line each: narrow with --kind ${kinds.join("|")} or --crate C`);
  return out;
}

export function main(argv: string[], w?: World): number {
  let kind: string | undefined;
  let crate: string | undefined;
  let max = 15;
  const words: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    if (a === "--kind" || a === "--crate" || a === "--max") {
      const v = argv[++i];
      if (v === undefined) return usage();
      if (a === "--kind") {
        kind = KINDS[v];
        if (kind === undefined) return usage(`unknown kind ${v}`);
      } else if (a === "--crate") crate = v;
      else max = Number(v);
    } else if (a.startsWith("--") || a === "-h") return usage();
    else words.push(a);
  }
  if (words.length !== 1 || !(max >= 2)) return usage();
  const hits = lookup(words[0] ?? "", { kind, crate }, w ?? defaultWorld());
  if (!hits.length) {
    console.log(`${words[0]}: nothing found${kind ? ` of kind ${kind}` : ""}${crate ? ` in ${crate}` : ""}`);
    return 1;
  }
  for (const l of render(hits, max)) console.log(l);
  return 0;
}

function usage(why?: string): number {
  if (why) console.error(why);
  console.error(USAGE);
  return 2;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));

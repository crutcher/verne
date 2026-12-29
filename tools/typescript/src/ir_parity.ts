#!/usr/bin/env bun
/**
 * IR parity with JuliaLowering (#368; ported from `tools/python/ir_parity.py`, #1967): how much of verne's
 * lowered code is Julia's, statement by statement.
 *
 *     bun tools/typescript/src/ir_parity.ts                       the construct corpus, then 300 generated programs, seed 1
 *     bun tools/typescript/src/ir_parity.ts --fuzz 1000 --seed 7
 *     bun tools/typescript/src/ir_parity.ts --no-build --markdown  as tables, for an issue comment
 *     bun tools/typescript/src/ir_parity.ts --show 3               each construct's three worst cases, side by side
 *
 * Each program goes through lower's driver (`ir`, crates/verne/lower/driver) and through Julia 1.14's
 * `Meta.lower` (`ir` in tools/julia/difftest/lower.jl), a top-level statement at a time, each lowered in the
 * module the statements before it left. Both write each statement's code, and the code of each method it
 * defines, as `ir`'s `Show` writes statements (`%3`, `_1`, `Main.x`, `goto #7 if not %3`).
 *
 * Two statements are the same up to renumbering (#368): their forms and globals and literals are equal, a
 * slot is the same named slot (a temporary, unnamed or `tmp`, any temporary, one to one), an SSA value
 * names the statement paired with the other's, and a jump lands where the other's does in the pairing.
 * The pairing is the longest common subsequence of the statements with their numbers left out (Python's
 * `difflib.SequenceMatcher`, ported in `matchingBlocks`); a pair whose numbers don't agree doesn't count. A
 * code's parity is its pairs over the longer code's length.
 *
 * It reports, and never fails on a difference: the difftest is informative until a milestone's forms
 * reach parity (#368). The generated programs are `lib/difftest_gens/index.ts`'s `irPrograms`; the
 * driver and Julia run as `difftest.ts` runs them.
 */
import { join } from "node:path";
import { writeErr, writeOut } from "../lib/output.ts";
import { pyText } from "../lib/pipes.ts";
import { pyRepr } from "../lib/pyrepr.ts";
import { ROOT, WORD } from "../lib/toolkit.ts";
import { closeServers, crates, Generators, pyInt, runDriver, runJulia, TOO_SLOW } from "./difftest.ts";

// ---- The construct corpus

/** Programs by construct. Only the last top-level statement is scored, with the methods it defines: the ones before it set up the globals it reads. */
export const CORPUS: Record<string, string[]> = {
  calls: ["print(1)", "print(1, 2)", "x = 1\nprint(x)", "print(1 + 2 * 3)", "x = 1\nx + 1", "f(a; k = 1) = a\nf(1, k = 2)", "1 < 2 < 3", "(1, 2)"],
  assignments: [
    "x = 1", "x = 1\ny = x + 1", "x = 1\nx += 2", "let a = 1\n a + 2\nend", "let a = 1\n a = a + 1\n a\nend", "a, b = 1, 2",
    "let\n local a\n a = 3\nend", "global g = 4",
  ],
  indexing: [
    "a = (1, 2)\na[2]", "a = (1, 2)\na[end]", "a[i] = v", "a[i, j] = f(v)", "a[i, end] = f(v)", "a[begin] = v", "a[f(end)] = v",
    "a[b[end]] = v", "a[i] += v", "a[f(i), 2] += v", "f()[1] *= 2", "a[end] -= 1", "a[i, end] ^= -1",
    "a[i, s...] = v", "a[f(i), s..., end] = v", "a[1, s..., end, t...] = v", "a[i, s...] += v", "f()[s..., g()] -= v", "a[i] = b[j] = f(x)", "a[i] = x = 1",
  ],
  // Vector literals (#2060) and typed ones (#2061).
  vectors: ["[1, 2]", "[]", "x = 1\n[x, x + 1]", "[f(1), [2]]", "Int[1, 2]", "Int[]"],
  "if/while": [
    "x = 1\nif x < 2\n print(1)\nend", "x = 1\nif x < 2\n print(1)\nelse\n print(2)\nend", "x = 1\nx < 2 ? 3 : 4", "x = true\nx && print(1)",
    "x = false\nx || print(1)", "x = 0\nwhile x < 3\n global x = x + 1\nend", "let i = 0\n while i < 3\n  i = i + 1\n end\nend",
    "for i in 1:3\n print(i)\nend",
  ],
  functions: [
    "function f end", "f(x) = x + 1", "function f(a, b::Int)\n a + b\nend", "function f(xs...)\n xs\nend", "f(x) = x + 1\nf(2)",
    "function f(x)\n y = x * 2\n return y\nend", "abstract type A end", "struct S\n a\nend",
  ],
  "#self#": ["g() = 1", "f(n) = n < 1 ? 0 : f(n - 1)", "f(x, y = 1) = x + y", "function f(x)\n f\nend"],
  where: [
    "Vector{T} where T", "Vector{T} where T<:Integer", "A where T>:Int", "A where Int<:T<:Number", "Pair{T, S} where {T, S<:T}",
    "Vector{<:Integer}", "Pair{<:Integer, >:Int}", "Pair{<:Integer, T} where T",
    // A method's static parameters (#1519).
    "f(x::T) where T = x", "f(x::S, y::Vector{T}, z::T...) where {T, S<:Vector{T}} = (T, S)", "g(x::Vector{<:T}) where T = 1",
  ],
};

/** A program's text as the case operand the oracle and driver read: its UTF-8 bytes as one number, in hex. */
export function textHex(src: string): string {
  return Buffer.from(src, "utf8").toString("hex").replace(/^0+/, "") || "0";
}

// ---- Python's values, for the statements as `ir_parity.py` read them

/** A statement or a part of one: Python's tuples are arrays, its ints numbers. */
export type V = string | number | V[];

/** A value as a key for equality and maps: Python's `==` on tuples of strings and ints. */
const show = (v: V) => JSON.stringify(v);

/** The number of code points in `s`, Python's `len`. */
const len = (s: string) => Array.from(s).length;
const padEnd = (s: string, w: number) => s + " ".repeat(Math.max(0, w - len(s)));
const padStart = (s: string, w: number) => " ".repeat(Math.max(0, w - len(s))) + s;

/** Python's `format(v, ".0f")`: to the nearest integer, a tie to the even one. */
export function fixed0(v: number): string {
  const f = Math.floor(v);
  if (v - f === 0.5) return String(f % 2 === 0 ? f : f + 1);
  return String(Math.round(v));
}

// ---- Reading the answers

export type Code = [string, string[], string[]];

/** A driver's or Julia's answer: its codes, each `[kind, slotnames, statements]` with kind `top` or `body`, and whether it stopped at a lowering error; null if the program didn't parse. */
export function parseAnswer(hexed: string): [Code[], boolean] | null {
  if (["error", "none", TOO_SLOW, "refused"].includes(hexed)) return null;
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(hexed.replace(/ /g, ""))) throw new Error(`non-hexadecimal number found in fromhex() arg: ${hexed}`);
  const text = new TextDecoder().decode(Buffer.from(hexed.replace(/ /g, ""), "hex"));
  const codes: [string, string[] | null, string[]][] = [];
  let error = false;
  for (const ln of text.split("\n")) {
    const last = codes[codes.length - 1];
    if (ln === "top" || ln === "body") codes.push([ln, null, []]);
    else if (ln === "error") error = true;
    else if (ln === "ill") continue; // verne's driver: `ir::well_formed` refuses the code; `illCodes` counts them (#1925).
    else if (ln.startsWith("slots ") && last !== undefined && last[1] === null) {
      const names = ln.slice("slots ".length);
      last[1] = names ? names.split(",") : [];
    } else if (ln && last !== undefined) last[2].push(ln);
  }
  return [codes.map(([k, s, c]) => [k, s ?? [], c]), error];
}

/** How many of verne's codes in a driver's answer `ir::well_formed` refuses: lower's driver writes `ill` before each (#1925). Lowering should never give one. */
export function illCodes(hexed: string): number {
  if (["error", "none", TOO_SLOW, "refused"].includes(hexed)) return 0;
  return new TextDecoder().decode(Buffer.from(hexed.replace(/ /g, ""), "hex")).split("\n").filter((ln) => ln === "ill").length;
}

/** A call's arguments: `inner` split at its commas outside parentheses. */
export function splitArgs(inner: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  const chars = Array.from(inner);
  chars.forEach((ch, i) => {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) {
      out.push(pyStripS(chars.slice(start, i).join("")));
      start = i + 1;
    }
  });
  const rest = pyStripS(chars.slice(start).join(""));
  if (rest || out.length) out.push(rest);
  return out;
}

const SPACE_RUN = /^[\t\n\v\f\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+|[\t\n\v\f\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/gu;
const pyStripS = (s: string) => s.replace(SPACE_RUN, "");

const GLOBAL = new RegExp(`^([A-Za-z_]${WORD}*)\\.(.+)$`, "u");
const CALLEE = new RegExp(`^(%\\d+|_\\d+|[A-Za-z_]${WORD}*\\..+)$`, "u");

/** An operand: `['ssa', k]`, `['slot', k]`, `['g', module, name]`, or `['lit', text]`. */
export function operand(s: string): V {
  if (/^%\d+$/.test(s)) return ["ssa", Number(s.slice(1))];
  if (/^_\d+$/.test(s)) return ["slot", Number(s.slice(1))];
  if (s.startsWith("$(")) return ["lit", s];
  const m = GLOBAL.exec(s);
  if (m && !(m[1] ?? "").includes("(")) return ["g", m[1] ?? "", m[2] ?? ""];
  return ["lit", s];
}

/** A call, `['call', [callee, args...]]`, an interpolation `['expr', head, args]`, or an operand, `['atom', x]`. */
export function callOrAtom(s: string): V {
  if (s.endsWith(")")) {
    let depth = 0;
    for (let i = s.length - 1; i >= 0; i--) {
      if (s[i] === ")") depth++;
      else if (s[i] === "(") {
        depth--;
        if (depth === 0) {
          const head = s.slice(0, i);
          const inner = s.slice(i + 1, -1);
          if (head.startsWith("$(")) return ["expr", head.slice(2, -1), splitArgs(inner).map(operand)];
          if (CALLEE.test(head)) return ["call", [operand(head), ...splitArgs(inner).map(operand)]];
          break;
        }
      }
    }
  }
  return ["atom", operand(s)];
}

/** Where `s` has its assignment's ` = `, outside parentheses, or -1. */
function topAssign(s: string): number {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")") depth--;
    else if (depth === 0 && s.startsWith(" = ", i)) return i;
  }
  return -1;
}

/** A statement, read from `ir`'s `Show` text, as an array whose first element is its form. */
export function statement(s: string): V {
  if (s === "latestworld" || s === "unreachable" || s === "the_exception") return [s];
  let m = /^goto #(\d+) if not (.+)$/.exec(s);
  if (m) return ["gotoifnot", operand(m[2] ?? ""), ["label", Number(m[1])]];
  m = /^goto #(\d+)$/.exec(s);
  if (m) return ["goto", ["label", Number(m[1])]];
  if (s.startsWith("return ")) return ["return", operand(s.slice("return ".length))];
  m = /^(newvar|isdefined) (.+)$/.exec(s);
  if (m) return [m[1] ?? "", operand(m[2] ?? "")];
  m = /^declare_function (.+)$/.exec(s);
  if (m) return ["call", [["g", "Core", "define_method"], ["lit", "Main"], ["lit", `:${m[1]}`]]];
  m = /^define_method (.+?)\((.*)\)(?: where \{(.*)\})? body #\d+$/.exec(s);
  if (m) return ["define_method", ["g", "Main", m[1] ?? ""], splitArgs(m[2] ?? "").map(operand), splitArgs(m[3] ?? "").map(operand)];
  m = /^static_parameter (\d+)$/.exec(s);
  if (m) return ["static_parameter", Number(m[1])];
  m = /^enter #(\d+)$/.exec(s);
  if (m) return ["enter", ["label", Number(m[1])]];
  m = /^leave (.+)$/.exec(s);
  if (m) return ["leave", splitArgs(m[1] ?? "").map(operand)];
  m = /^pop_exception (.+)$/.exec(s);
  if (m) return ["pop_exception", operand(m[1] ?? "")];
  for (const form of ["declare_type", "declare_struct"]) {
    if (s.startsWith(`${form} `)) return [form, ["lit", s.slice(form.length + 1)]];
  }
  if (s.startsWith("new(") && s.endsWith(")")) return ["new", splitArgs(s.slice(4, -1)).map(operand)];
  const at = topAssign(s);
  if (at >= 0) return ["assign", operand(s.slice(0, at)), callOrAtom(s.slice(at + 3))];
  return callOrAtom(s);
}

// ---- Comparing

/** Whether a slot's name is a temporary's: unnamed, or JuliaLowering's `tmp`, or flisp's `#...`. */
export const temporary = (name: string) => name === "" || name === "tmp" || (name.startsWith("#") && name !== "#self#");

const NUMBERED = new Set(["ssa", "slot", "label"]);

/** The numbered parts of a statement, in order: `['ssa', k]`, `['slot', k]` and `['label', k]`. */
export function leaves(x: V, out: [string, number][] = []): [string, number][] {
  if (Array.isArray(x)) {
    if (x.length === 2 && NUMBERED.has(x[0] as string) && typeof x[1] === "number") out.push([x[0] as string, x[1]]);
    else for (const y of x) leaves(y, out);
  }
  return out;
}

/** A statement with its numbers left out: an SSA value `%`, a label `#`, a slot its name (a temporary `_`). */
export function key(x: V, names: string[]): V {
  if (Array.isArray(x)) {
    if (x.length === 2 && typeof x[1] === "number") {
      if (x[0] === "ssa") return ["%"];
      if (x[0] === "label") return ["#"];
      if (x[0] === "slot") {
        const k = x[1];
        const n = 1 <= k && k <= names.length ? (names[k - 1] as string) : "?";
        return temporary(n) ? ["_"] : ["slot", n];
      }
    }
    return x.map((y) => key(y, names));
  }
  return x;
}

/** Python's `difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks()`, on keys. */
export function matchingBlocks(a: string[], b: string[]): [number, number, number][] {
  const b2j = new Map<string, number[]>();
  b.forEach((elt, j) => {
    const js = b2j.get(elt);
    if (js) js.push(j);
    else b2j.set(elt, [j]);
  });
  const longest = (alo: number, ahi: number, blo: number, bhi: number): [number, number, number] => {
    let [besti, bestj, bestsize] = [alo, blo, 0];
    let j2len = new Map<number, number>();
    for (let i = alo; i < ahi; i++) {
      const newj2len = new Map<number, number>();
      for (const j of b2j.get(a[i] as string) ?? []) {
        if (j < blo) continue;
        if (j >= bhi) break;
        const k = (j2len.get(j - 1) ?? 0) + 1;
        newj2len.set(j, k);
        if (k > bestsize) [besti, bestj, bestsize] = [i - k + 1, j - k + 1, k];
      }
      j2len = newj2len;
    }
    while (besti > alo && bestj > blo && a[besti - 1] === b[bestj - 1]) [besti, bestj, bestsize] = [besti - 1, bestj - 1, bestsize + 1];
    while (besti + bestsize < ahi && bestj + bestsize < bhi && a[besti + bestsize] === b[bestj + bestsize]) bestsize++;
    return [besti, bestj, bestsize];
  };
  const queue: [number, number, number, number][] = [[0, a.length, 0, b.length]];
  const blocks: [number, number, number][] = [];
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop() as [number, number, number, number];
    const [i, j, k] = longest(alo, ahi, blo, bhi);
    if (k) {
      blocks.push([i, j, k]);
      if (alo < i && blo < j) queue.push([alo, i, blo, j]);
      if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]);
    }
  }
  blocks.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
  const out: [number, number, number][] = [];
  let [i1, j1, k1] = [0, 0, 0];
  for (const [i2, j2, k2] of blocks) {
    if (i1 + k1 === i2 && j1 + k1 === j2) k1 += k2;
    else {
      if (k1) out.push([i1, j1, k1]);
      [i1, j1, k1] = [i2, j2, k2];
    }
  }
  if (k1) out.push([i1, j1, k1]);
  out.push([a.length, b.length, 0]);
  return out;
}

/** Julia's code and verne's, each `[slotnames, statements]`: the pairs, as [Julia's index, verne's], of the statements that are the same up to renumbering. */
export function compareCode(julia: [string[], V[]], verne: [string[], V[]]): [number, number][] {
  const [[jn, js], [vn, vs]] = [julia, verne];
  const jk = js.map((s) => show(key(s, jn)));
  const vk = vs.map((s) => show(key(s, vn)));
  let pairs: [number, number][] = matchingBlocks(jk, vk).flatMap(([a, b, size]) =>
    Array.from({ length: size }, (_, i): [number, number] => [a + i, b + i]),
  );
  // An operand matches only if the statements that made it matched (#1615), repeated over the survivors until none is dropped.
  for (;;) {
    const good = surviving(pairs, js, vs);
    if (good.length === pairs.length) return good;
    pairs = good;
  }
}

/** The pairs, in order, whose operands match given `pairs`: an SSA operand names a paired statement, a jump lands on paired statements, and slots pair one to one. */
export function surviving(pairs: [number, number][], js: V[], vs: V[]): [number, number][] {
  const fwd = new Map(pairs);
  const vpaired = [...fwd.values()].sort((x, y) => x - y);
  const jpaired = [...fwd.keys()].sort((x, y) => x - y);
  const lands = (lj: number, lv: number) => {
    const nj = jpaired.find((i) => i >= lj - 1);
    const nv = vpaired.find((i) => i >= lv - 1);
    return (nj === undefined && nv === undefined) || (nj !== undefined && fwd.get(nj) === nv);
  };
  let slotFwd = new Map<number, number>();
  let slotBack = new Map<number, number>();
  const good: [number, number][] = [];
  for (const [i, j] of pairs) {
    let ok = true;
    const fw = new Map(slotFwd);
    const bk = new Map(slotBack);
    const lj = leaves(js[i] as V);
    const lv = leaves(vs[j] as V);
    for (let n = 0; n < Math.min(lj.length, lv.length); n++) {
      const [kind, a] = lj[n] as [string, number];
      const b = (lv[n] as [string, number])[1];
      if (kind === "ssa") ok = fwd.get(a - 1) === b - 1;
      else if (kind === "label") ok = lands(a, b);
      else {
        if (!fw.has(a)) fw.set(a, b);
        ok = fw.get(a) === b;
        if (ok) {
          if (!bk.has(b)) bk.set(b, a);
          ok = bk.get(b) === a;
        }
      }
      if (!ok) break;
    }
    if (ok) {
      slotFwd = fw;
      slotBack = bk;
      good.push([i, j]);
    }
  }
  return good;
}

/** A statement's kind, for the gap table: its form, and the callee when that is a global of Core or Base. */
export function form(s: V[]): string {
  const callKind = (c: V[]) => {
    const f = (c[1] as V[])[0] as V[];
    if (f[0] === "g" && (f[1] === "Core" || f[1] === "Base")) return `call ${f[1]}.${f[2]}`;
    if (f[0] === "g") return "call Main global";
    return ({ ssa: "call %", slot: "call slot" } as Record<string, string>)[f[0] as string] ?? "call ?";
  };
  const atomKind = (x: V[]) => {
    if (x[0] === "g") return x[1] === "Main" ? "Main global" : `${x[1]}.${x[2]}`;
    return ({ ssa: "%", slot: "slot" } as Record<string, string>)[x[0] as string] ?? "literal";
  };
  if (s[0] === "call") return callKind(s);
  if (s[0] === "atom") {
    const x = s[1] as V[];
    if (x[0] === "lit" && (x[1] as string).startsWith("quote(")) return "quote (line info)";
    return `load ${atomKind(x)}`;
  }
  if (s[0] === "assign") {
    const lhs = (s[1] as V[])[0] === "slot" ? "slot" : "global";
    const r = s[2] as V[];
    const rhs = r[0] === "call" ? callKind(r) : r[0] === "atom" ? `atom ${atomKind(r[1] as V[])}` : (r[0] as string);
    return `${lhs} = ${rhs}`;
  }
  if (s[0] === "expr") return `$(${s[1]})`;
  return s[0] as string;
}

// ---- Scoring a case

/** Python's `Counter`, as far as the report uses it: counts in first-seen order, `most_common` stable. */
export class Counter {
  readonly counts = new Map<string, number>();
  add(k: string, n = 1): void {
    this.counts.set(k, (this.counts.get(k) ?? 0) + n);
  }
  mostCommon(n: number): [string, number][] {
    if (n <= 0) return [];
    return [...this.counts.entries()].sort((x, y) => y[1] - x[1]).slice(0, n);
  }
}

/** Statements matched, and the longer side's count, summed; the unmatched statements by kind; the codes whose slot names are the same. */
export class Tally {
  matched = 0;
  longer = 0;
  codes = 0;
  cases = 0;
  sameSlots = 0;
  refused = 0;
  juliaErrors = 0;
  cut = 0;
  ill = 0;
  illCases: (string | null)[] = [];
  juliaGap = new Counter();
  verneGap = new Counter();
  scores: [number, string | null, string, string][] = [];
  parity(): number {
    return this.longer ? this.matched / this.longer : 1.0;
  }
}

/** Adds one case to `tally`; its parity, or null when Julia didn't lower it. With `lastOnly`, only the last top-level statement and its bodies count. */
export function scoreCase(tally: Tally, jans: string, vans: string, lastOnly: boolean, src: string | null = null): number | null {
  const j = parseAnswer(jans);
  const v = parseAnswer(vans);
  const ill = illCodes(vans);
  if (ill) {
    tally.ill += ill;
    tally.illCases.push(src);
  }
  if (j === null || (j[1] && !j[0].length)) {
    tally.juliaErrors++;
    return null;
  }
  const [jcodes] = j;
  const [vcodes, verr] = v ?? [[], true];
  const groups = (codes: Code[]) => {
    const out: [string[], string[]][][] = [];
    for (const [kind, names, stmts] of codes) {
      if (kind === "top" || !out.length) out.push([]);
      out[out.length - 1]?.push([names, stmts]);
    }
    return out;
  };
  let jg = groups(jcodes);
  let vg = groups(vcodes);
  if (lastOnly) {
    const n = jg.length;
    jg = jg.slice(n - 1);
    vg = vg.slice(n - 1, n);
  }
  if (vg.length < jg.length) {
    // Verne stopped earlier: at a lowering error (refused), or at a statement whose run stopped.
    if (verr || v === null) tally.refused++;
    else tally.cut++;
  }
  let matched = 0;
  let longer = 0;
  const unnamed = (ns: string[]) => ns.map((n) => (temporary(n) ? "" : n));
  jg.forEach((jgroup, k) => {
    const vgroup = vg[k] ?? [];
    jgroup.forEach(([jn, jsrc], c) => {
      const [vn, vsrc] = vgroup[c] ?? [[], []];
      const js = jsrc.map(statement);
      const vs = vsrc.map(statement);
      const good = compareCode([jn, js], [vn, vs]);
      tally.codes++;
      if (show(unnamed(jn)) === show(unnamed(vn))) tally.sameSlots++;
      const gj = new Set(good.map(([i]) => i));
      const gv = new Set(good.map(([, b]) => b));
      js.forEach((s, i) => {
        if (!gj.has(i)) tally.juliaGap.add(form(s as V[]));
      });
      vs.forEach((s, i) => {
        if (!gv.has(i)) tally.verneGap.add(form(s as V[]));
      });
      matched += good.length;
      longer += Math.max(js.length, vs.length);
    });
    // A method body verne has and Julia doesn't.
    for (const [, vsrc] of vgroup.slice(jgroup.length)) {
      const vs = vsrc.map(statement);
      for (const s of vs) tally.verneGap.add(form(s as V[]));
      longer += vs.length;
    }
  });
  tally.matched += matched;
  tally.longer += longer;
  tally.cases++;
  const p = longer ? matched / longer : 1.0;
  tally.scores.push([p, src, jans, vans]);
  return p;
}

// ---- Showing

/** Julia's code and verne's, one column each. */
export function sideBySide(jans: string, vans: string): string {
  const lines = (ans: string) => {
    const p = parseAnswer(ans);
    if (p === null) return [ans];
    const out: string[] = [];
    for (const [kind, names, stmts] of p[0]) {
      out.push(`-- ${kind} [${names.join(",")}]`);
      stmts.forEach((s, k) => out.push(`${padStart(String(k + 1), 3)} ${s}`));
    }
    return p[1] ? [...out, "error"] : out;
  };
  const a = lines(jans);
  const b = lines(vans);
  const w = Math.max(...a.map(len), 20);
  return Array.from({ length: Math.max(a.length, b.length) }, (_, k) => `  ${padEnd(a[k] ?? "", w)}  | ${b[k] ?? ""}`).join("\n");
}

const print = (text = "") => writeOut(`${text}\n`);

export function report(byConstruct: Map<string, Tally>, generated: Tally, markdown: boolean, showN: number, top: number): void {
  const pct = (t: Tally) => `${fixed0(100 * t.parity())}%`;
  const rows: [string, Tally][] = [...byConstruct.entries(), ...(generated.cases ? [["generated programs", generated] as [string, Tally]] : [])];
  if (markdown) {
    print("| Construct | Cases | Statements matched | Parity | Codes with Julia's slot names | Verne refused |");
    print("|---|---:|---:|---:|---:|---:|");
    for (const [name, t] of rows) print(`| ${name} | ${t.cases} | ${t.matched} / ${t.longer} | ${pct(t)} | ${t.sameSlots} / ${t.codes} | ${t.refused} |`);
  } else {
    print(`${padEnd("construct", 20)} ${padStart("cases", 5)} ${padStart("matched", 12)} ${padStart("parity", 7)} ${padStart("slots", 9)} ${padStart("refused", 7)}`);
    for (const [name, t] of rows) {
      print(
        `${padEnd(name, 20)} ${padStart(String(t.cases), 5)} ${padStart(`${t.matched}/${t.longer}`, 12)} ${padStart(pct(t), 7)} ` +
          `${padStart(`${t.sameSlots}/${t.codes}`, 9)} ${padStart(String(t.refused), 7)}`,
      );
    }
  }
  const ill = rows.reduce((n, [, t]) => n + t.ill, 0);
  const illCases = rows.flatMap(([, t]) => t.illCases);
  print(`\nVerne's codes \`ir::well_formed\` refuses: ${ill}` + illCases.slice(0, 3).map((src) => `\n  ${JSON.stringify(src)}`).join(""));
  const juliaGap = new Counter();
  const verneGap = new Counter();
  for (const [, t] of rows) {
    for (const [k, n] of t.juliaGap.counts) juliaGap.add(k, n);
    for (const [k, n] of t.verneGap.counts) verneGap.add(k, n);
  }
  for (const [title, gap] of [["Julia's statements verne doesn't emit", juliaGap], ["Verne's statements Julia doesn't emit", verneGap]] as const) {
    print();
    if (markdown) {
      print(`**${title}**, by kind (top ${top}):\n`);
      print("| Kind | Statements |\n|---|---:|");
      for (const [k, n] of gap.mostCommon(top)) print(`| \`${k}\` | ${n} |`);
    } else {
      print(`${title}, by kind:`);
      for (const [k, n] of gap.mostCommon(top)) print(`  ${padStart(String(n), 6)}  ${k}`);
    }
  }
  if (showN) {
    for (const [name, t] of rows) {
      const worst = [...t.scores].sort((x, y) => x[0] - y[0]).slice(0, showN);
      for (const [p, src, jans, vans] of worst) {
        print(`\n== ${name}: ${fixed0(100 * p)}%  ${src === null ? "None" : pyRepr(src)}\n  ${padEnd("julia", 20)}    verne`);
        print(sideBySide(jans, vans));
      }
    }
  }
}

// ---- The command

interface Args {
  fuzz: bigint;
  seed: bigint;
  noBuild: boolean;
  markdown: boolean;
  show: number;
  top: number;
}

class Usage extends Error {}

const USAGE = "usage: ir_parity.ts [-h] [--fuzz FUZZ] [--seed SEED] [--no-build] [--markdown] [--show SHOW] [--top TOP]\n";

export function parseArgs(argv: string[]): Args | "help" {
  const args: Args = { fuzz: 300n, seed: 1n, noBuild: false, markdown: false, show: 0, top: 20 };
  const flags = ["--help", "--fuzz", "--seed", "--no-build", "--markdown", "--show", "--top"];
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i] as string;
    if (word === "-h") return "help";
    if (!word.startsWith("-") || /^-\d/.test(word)) throw new Usage(`unrecognized arguments: ${argv.slice(i).join(" ")}`);
    const [name, inline] = word.includes("=") ? [word.slice(0, word.indexOf("=")), word.slice(word.indexOf("=") + 1)] : [word, null];
    const matches = flags.filter((f) => f.startsWith(name));
    const flag = matches.includes(name) ? name : matches.length === 1 ? matches[0] : undefined;
    if (flag === undefined) {
      throw new Usage(matches.length > 1 ? `ambiguous option: ${name} could match ${matches.join(", ")}` : `unrecognized arguments: ${word}`);
    }
    if (flag === "--help") return "help";
    if (flag === "--no-build" || flag === "--markdown") {
      if (inline !== null) throw new Usage(`argument ${flag}: ignored explicit argument '${inline}'`);
      if (flag === "--no-build") args.noBuild = true;
      else args.markdown = true;
      continue;
    }
    let value = inline;
    if (value === null) {
      const next = argv[i + 1];
      if (next === undefined || (next.startsWith("-") && !/^-\d/.test(next))) throw new Usage(`argument ${flag}: expected one argument`);
      value = next;
      i++;
    }
    let n: bigint;
    try {
      n = pyInt(value);
    } catch {
      throw new Usage(`argument ${flag}: invalid int value: '${value}'`);
    }
    if (flag === "--fuzz") args.fuzz = n;
    else if (flag === "--seed") args.seed = n;
    else if (flag === "--show") args.show = Number(n);
    else args.top = Number(n);
  }
  return args;
}

export async function main(argv: string[]): Promise<number> {
  let parsed: Args | "help";
  try {
    parsed = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof Usage)) throw e;
    writeErr(`${USAGE}ir_parity.ts: error: ${e.message}\n`);
    return 2;
  }
  if (parsed === "help") {
    writeOut(USAGE);
    return 0;
  }
  const args = parsed;
  const lower = crates().lower;
  if (lower === undefined) throw new Error("no crate lower in lib/difftest_gens");
  if (!args.noBuild) {
    const built = Bun.spawnSync(["bazel", "build", lower.driver], { cwd: ROOT });
    if (built.exitCode !== 0) {
      writeErr(`error: building ${lower.driver} failed:\n${Array.from(pyText(built.stderr)).slice(-3000).join("")}\n`);
      return 1;
    }
  }
  const gens = new Generators("lower", []);
  try {
    const cases: [string, string, boolean][] = Object.entries(CORPUS).flatMap(([name, srcs]) => srcs.map((src): [string, string, boolean] => [name, src, true]));
    for (const program of await gens.irPrograms(args.fuzz, args.seed)) {
      cases.push(["generated programs", new TextDecoder().decode(Buffer.from(program.line, "hex")), false]);
    }
    const lines = cases.map(([, src]) => `ir ${textHex(src)}`);
    const got = runDriver(join(ROOT, lower.binary), lines);
    const want = await runJulia("lower", lines);
    if (got.length !== lines.length || want.length !== lines.length) {
      writeErr(`error: ${lines.length} cases gave ${got.length} answers from the driver and ${want.length} from Julia\n`);
      return 1;
    }
    const byConstruct = new Map(Object.keys(CORPUS).map((name) => [name, new Tally()]));
    const generated = new Tally();
    cases.forEach(([name, src, lastOnly], i) => scoreCase(byConstruct.get(name) ?? generated, want[i] ?? "", got[i] ?? "", lastOnly, src));
    const corpus = Object.values(CORPUS).reduce((n, v) => n + v.length, 0);
    print(
      `IR parity with Julia 1.14's lowering${args.fuzz !== 0n ? ` (seed ${args.seed})` : ""}: ` +
        `${corpus} corpus programs, ${args.fuzz} generated ` +
        `(${generated.juliaErrors} Julia didn't lower, ${generated.cut} cut short where verne's run stopped)\n`,
    );
    report(byConstruct, generated, args.markdown, args.show, args.top);
    return 0;
  } finally {
    gens.close();
    closeServers();
  }
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));

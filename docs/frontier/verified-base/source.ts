#!/usr/bin/env bun
/**
 * Would `main` answer a call from Julia's own source, if the stand-in for the function were switched off? For
 * each call of `calls.tsv`: rc1's text of the method that rc1 picks and of what lies below it goes into Base's
 * prelude, one statement after the other; a statement that stops is left out and noted; then the call runs
 * with the stand-in off, on both evaluators, and is held against rc1.
 *
 *     bun docs/frontier/verified-base/source.ts --lab BINARY [--out FILE] [--key KEY ...] [--methods FILE] [--as FIX,FIX...]
 *         [--answers FILE] [--trial]
 *
 * One function at a time: the functions below it that have a row of `builtins.tsv` stay stand-ins.
 * Columns: `today` (who answers the call on `main` as it is: source, stand-in, primitive, or the refusal), then for
 * the trial call `loads` (the statements that stop, as `place code`), `runs` (right, refused CODE, wrong, or
 * `unloaded` if the method itself doesn't load), and `edge`, the same for the edge call. BINARY is this
 * branch's `verne_unproved` (`crates/verne/eval/src/lab.rs`: the trace, the switch, the prelude from a file).
 *
 * `--as` asks what lies behind a gap of `main`, by a switch or a change of the text that closes it:
 *   where   a method with static parameters may define a function of Base (`VERNE_LAB_FIX`)
 *   splat   `Union{X...}` is written out
 *   bare    `add_int(x, y)` becomes `Base.add_int(x, y)`
 *   ctor    `Int8(x) = …` becomes `(::Type{Int8})(x) = …`
 * `--answers` keeps rc1's answers in a file for the next run; `--trial` leaves the edge calls out.
 * `throw` and the integer intrinsics are pull requests, so other binaries.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { judge as judged, juliaCommand, run, type Ran } from "./answers.ts";
import { classes, trace } from "./routes.ts";

const HERE = import.meta.dir;
const ROOT = resolve(HERE, "../../..");
const PRELUDE = join(ROOT, "crates/verne/lower/prelude/base");
const BUILTINS = join(ROOT, "crates/verne/eval/builtins.tsv");

export type Call = { key: string; name: string; pre: string; trial: string; edge: string };
export type Statement = { what: string; key: string; call: string; depth: number; at: string; mod: string; kind: string; sig: string; text: string };
export type Stop = { at: string; code: string; text: string; sig: string };
export type Result = { verdict: string; code: string; note: string; stops: Stop[]; own: Statement | undefined; used: string[]; loaded: number };

/** The program's folder has another name in each run, and rc1's answers may come from an earlier one. */
const nameless = (r: Ran): Ran => ({ ...r, err: r.err.replace(/\/vbase-\w+\//g, "/vbase/") });
const judge = (a: Ran, b: Ran) => judged(nameless(a), nameless(b));

const tsv = (text: string): string[][] => text.trimEnd().split("\n").map((l) => l.split("\t"));
export const calls = (): Call[] => tsv(readFileSync(join(HERE, "calls.tsv"), "utf8")).slice(1).map(([key, name, pre, trial, edge]) => ({ key: key!, name: name!, pre: pre!, trial: trial!, edge: edge! }));
const unescape = (s: string): string => s.replace(/\\(u[0-9a-f]{1,4}|U[0-9a-f]{1,8}|x[0-9a-f]{2}|.)/g, (_, c: string) => (c === "n" ? "\n" : c === "t" ? "\t" : c === "e" ? "\x1b" : /^[uUx]./.test(c) ? String.fromCodePoint(parseInt(c.slice(1), 16)) : c));

export const stock = readdirSync(PRELUDE).filter((f) => f.endsWith(".jl")).sort().map((f) => readFileSync(join(PRELUDE, f), "utf8")).join("\n");

const tuples = new Map<string, string>();
let intrinsics: RegExp | undefined;
const BUILT = "Int8|UInt8|Int16|UInt16|Int32|UInt32|Int64|UInt64|Int128|UInt128|Int|UInt|Bool|Char|Float16|Float32|Float64|String|Symbol|SubString|TypeVar|UnionAll|BigInt";

/** A text of rc1 with some of `main`'s gaps written around. */
export function rewritten(text: string, as: Set<string>): string {
  let t = text;
  if (as.has("splat")) t = t.replace(/(\w+)\.\.\.(?=[,}])/g, (all, n: string) => tuples.get(n) ?? all);
  if (as.has("bare") && intrinsics) t = t.replace(intrinsics, "Base.$1");
  if (as.has("ctor")) t = t.replace(new RegExp(`^(@inline\\s+|function\\s+)?(${BUILT})\\((?!::Type)`), "$1(::Type{$2})(");
  return t;
}

/** rc1's side: the method of each call, and the methods and constants below it. */
export function statements(file = ""): Statement[] {
  let text = "";
  if (file) text = readFileSync(file, "utf8");
  else {
    const dir = mkdtempSync(join(tmpdir(), "vbase-"));
    writeFileSync(join(dir, "pins"), [...stock.matchAll(/^#@ (.*)$/gm)].map((m) => m[1]).join("\n") + "\n");
    const r = spawnSync(join(ROOT, "tools/shell/julia_probe.sh"), [join(HERE, "julia/methods.jl"), join(HERE, "calls.tsv"), BUILTINS, join(dir, "pins")], { encoding: "utf8", maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(r.stderr);
    text = r.stdout;
  }
  for (const l of tsv(text)) {
    if (l[0] === "tuple") tuples.set(l[1]!, l[2]!);
    if (l[0] === "intrinsics") intrinsics = new RegExp(`(?<![\\w.:])(${l[1]!.split(" ").filter((n) => /^\w+$/.test(n)).join("|")})(?=\\()`, "g");
  }
  return tsv(text).filter((l) => l[0] === "method" || l[0] === "name").map(([what, key, call, depth, at, mod, kind, sig, body]) => ({ what: what!, key: key!, call: call!, depth: Number(depth), at: at!, mod: mod!, kind: kind!, sig: sig!, text: unescape(body ?? "") }));
}

export class Lab {
  private dir = mkdtempSync(join(tmpdir(), "vbase-"));
  private names = new Map<string, boolean>();
  constructor(readonly lab: string, readonly as = new Set<string>(), readonly julia = juliaCommand()) {}

  program(c: Call, expr: string): string {
    const f = join(this.dir, "call.jl");
    writeFileSync(f, `${c.pre ? `${c.pre}\n` : ""}${["println", "print"].includes(c.name) ? expr : `println(${expr})`}\n`);
    return f;
  }
  trace(root: string, file: string, prelude: string, off: string) {
    const p = join(this.dir, "prelude.jl");
    writeFileSync(p, prelude);
    return trace(this.lab, root, file, { VERNE_LAB_PRELUDE: p, VERNE_LAB_RETIRE: off, VERNE_LAB_FIX: [...this.as].join(" ") });
  }
  /** How the prelude ends: "" if it runs to its end, else the code. */
  loads(prelude: string, off = ""): string {
    const f = join(this.dir, "empty.jl");
    writeFileSync(f, "1\n");
    const w = this.trace("recursion", f, prelude, off).prelude.split(" ");
    return w[1] === "prelude-ok" ? "" : w[2] === "refused" ? `R${w[3]}` : w.length < 3 ? "syntax" : w[2]!;
  }
  /** Whether the prelude has a value for a name of Base as it is. */
  knows(name: string): boolean {
    let k = this.names.get(name);
    if (k === undefined) this.names.set(name, (k = this.loads(`${stock}\nconst vbz = ${name}\n`) === ""));
    return k;
  }

  /** The call `expr` with the stand-in off and `below` in the prelude, against Julia's run of it. */
  call(c: Call, expr: string, below: Statement[], j: Ran): Result {
    const own = below.at(-1);
    const todo = below.map((s) => ({ ...s, text: rewritten(s.text, this.as) })).filter((s) => s.text !== "" && !(s.what === "name" && this.knows(s.sig)) && !(s.what === "method" && stock.includes(s.text)));
    const texts = [...new Map(todo.map((s) => [s.at, s])).values()];
    const stops: Stop[] = below.filter((s) => s.what === "name" && s.kind === "none" && !this.knows(s.at)).map((s) => ({ at: s.at, code: "missing", text: "", sig: s.at }));
    let prelude = [stock, ...texts.map((s) => s.text)].join("\n");
    if (this.loads(prelude, c.name) !== "") {
      prelude = stock;
      for (const s of texts) {
        const code = this.loads(`${prelude}\n${s.text}\n`, c.name);
        if (code === "") prelude += `\n${s.text}\n`;
        else stops.push({ at: s.at, code, text: s.text, sig: s.sig });
      }
    }
    const f = this.program(c, expr);
    const got = ["recursion", "machine"].map((root) => {
      const t = this.trace(root, f, prelude, c.name);
      const r = run([this.lab, `--${root}`, f]);
      return { t, r };
    });
    const [a, b] = got as [(typeof got)[0], (typeof got)[0]];
    const status = (e: string) => (e === "" ? 0 : 1);
    const v = judge(j, { status: status(a.t.err), out: a.t.out, err: a.t.err, ms: 0 });
    // A name that rc1's Base has and Verne's doesn't: `verne` says `UndefVarError` where it should refuse.
    const undef = a.t.err.match(/UndefVarError: `([^`]+)` not defined/);
    if ((v.verdict === "wrong" || v.verdict === "text") && undef && !j.err.includes(undef[0]!)) return { verdict: "undefined", code: undef[1]!, note: "", stops, own, used: [], loaded: texts.length };
    const used = a.t.steps.filter((s) => s.who !== "host").map((s) => `${s.who} ${s.name}`);
    if (a.t.out !== b.t.out || a.t.err !== b.t.err) return { verdict: "roots differ", code: "", note: "", stops, own, used, loaded: texts.length };
    const ran = a.t.steps.some((s) => s.who === "source" && (s.name === c.name || s.name.endsWith(`.${c.name}`)));
    const verdict = v.verdict === "right" && !ran && classes.get(c.name) === "stand-in" ? "right, not by source" : v.verdict;
    return { verdict, code: v.code, note: v.note, stops, own, used, loaded: texts.length };
  }
}

/** Who answers a call on `main` as it is: the first step for the function's own name. */
export function today(lab: Lab, c: Call, expr: string, j: Ran): string {
  const f = lab.program(c, expr);
  const t = lab.trace("recursion", f, stock, "");
  const v = judge(j, { status: t.err === "" ? 0 : 1, out: t.out, err: t.err, ms: 0 });
  if (v.verdict === "refused") return `refused ${v.code}`;
  if (v.verdict !== "right") return v.verdict;
  const step = t.steps.find((s) => s.name === c.name || s.name.endsWith(`.${c.name}`));
  if (!step) return "right, no step";
  return step.who === "source" ? "source" : (classes.get(c.name) ?? "?");
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const only: string[] = [];
  let binary = "";
  let out = "";
  let methods = "";
  let verbose = false;
  let answers = "";
  let trialOnly = false;
  let as = new Set<string>();
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--lab") binary = args[++i]!;
    else if (args[i] === "--out") out = args[++i]!;
    else if (args[i] === "--methods") methods = args[++i]!;
    else if (args[i] === "--key") only.push(args[++i]!);
    else if (args[i] === "--as") as = new Set(args[++i]!.split(",").filter((x) => x));
    else if (args[i] === "--answers") answers = args[++i]!;
    else if (args[i] === "--trial") trialOnly = true;
    else if (args[i] === "--verbose") verbose = true;
  }
  const lab = new Lab(binary, as);
  const all = statements(methods);
  const kept: Record<string, Ran> = answers && existsSync(answers) ? JSON.parse(readFileSync(answers, "utf8")) : {};
  const fresh = answers !== "" && Object.keys(kept).length === 0;
  const rows = [["key", "name", "method", "today", "today_edge", "helpers", "stops", "trial", "edge", "note"].join("\t")];
  for (const c of calls()) {
    if (only.length && !only.includes(c.key)) continue;
    const r = (["trial", "edge"] as const).map((which) => {
      const id = `${c.key} ${which}`;
      const j = kept[id] ?? run([...lab.julia, lab.program(c, c[which])]);
      kept[id] = j;
      if (trialOnly && which === "edge") return undefined;
      return { now: as.size || trialOnly ? "" : today(lab, c, c[which], j), res: lab.call(c, c[which], all.filter((s) => s.key === c.key && s.call === which), j) };
    });
    const t = r[0]!;
    const e = r[1];
    const show = (x: Result | undefined) => !x ? "" : (x.own && x.stops.some((s) => s.at === x.own!.at) ? `unloaded ${x.stops.find((s) => s.at === x.own!.at)!.code}` : `${x.verdict}${x.code ? ` ${x.code}` : ""}`);
    rows.push([c.key, c.name, t.res.own?.at ?? "-", t.now, e?.now ?? "", String(Math.max(0, t.res.loaded - 1)), t.res.stops.map((s) => `${s.at} ${s.code}`).join(";"), show(t.res), show(e?.res), t.res.used.slice(-3).join(";")].join("\t"));
    if (verbose) for (const s of t.res.stops) console.error(`${c.key}\t${s.code}\t${s.at}\t${s.text.split("\n")[0]}`);
    if (!out) console.log(rows.at(-1));
  }
  if (fresh) writeFileSync(answers, JSON.stringify(kept));
  if (out) writeFileSync(out, rows.join("\n") + "\n");
}

/** Read the evaluator's prefix tree, interpret the five fields of a runner's Report, and say what they mean.
 *  Only this file and nf.ts need to know what a Julia answer looks like.
 */
import { readFileSync } from "node:fs";

// Decimal text preserves large bit patterns in the ending.
export type Value = string | { ctor: string; args: Value[] };

export function parse(text: string, ctors: string[]): Value {
  const stack: Value[] = [];
  const lines = text.trimEnd().split("\n");
  if (lines.at(-1)?.startsWith("T")) lines.pop();
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (/^N\d+$/.test(line)) {
      stack.push(line.slice(1));
      continue;
    }
    const m = /^C(\d+) (\d+)$/.exec(line);
    if (!m) throw Error("Malformed value at " + line);
    const ctor = ctors[Number(m[1])], count = Number(m[2]);
    if (!ctor || count > stack.length) throw Error("Unknown or incomplete constructor at " + line);
    stack.push({ ctor, args: stack.splice(stack.length - count, count).reverse() });
  }
  if (stack.length !== 1) throw Error("Expected one value");
  return stack[0]!;
}

function small(x: Value): number {
  if (typeof x !== "string" || !Number.isSafeInteger(Number(x))) throw Error("Expected a small natural");
  return Number(x);
}

function byte(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 255) throw Error("Bad byte");
  return n;
}

const nil = "std.List.Defs.[]", cons = "std.List.Defs.◌∷◌";
function bytes(x: Value): Buffer {
  const ns: number[] = [];
  while (typeof x !== "string" && x.ctor === cons && x.args.length === 2) {
    ns.push(byte(small(x.args[0]!)));
    x = x.args[1]!;
  }
  if (typeof x === "string" || x.ctor !== nil || x.args.length) throw Error("Bad byte list");
  return Buffer.from(ns);
}

export function report(value: Value) {
  if (typeof value === "string" || value.ctor !== "#record:0,1,2,3,4" || value.args.length !== 5)
    throw Error("Expected a Report");
  const [c, n, option, o, e] = value.args;
  if (!option || typeof option === "string" || !(
    (option.ctor === "std.Option.some" && option.args.length === 1) ||
    (option.ctor === "std.Option.none" && option.args.length === 0)
  )) throw Error("Bad Option Ending");
  return { code: small(c!), left: small(n!), end: option.args[0], out: bytes(o!), err: bytes(e!) };
}

export function byteList(b: Buffer): string {
  return b.length ? b.join(" ∷ ") + " ∷ []" : "[]";
}

// All lists inside an Ending are Text in the supplied definition. For nf,
// preserve every byte, every argument and the full names of constructors.
export function showEnding(end: Value | undefined, nf = false): string {
  if (end === undefined) return "none";
  const parts = ["some "], stack = [end];
  while (stack.length) {
    const x = stack.pop()!;
    if (typeof x === "string") parts.push(x);
    else if (x.ctor === nil || x.ctor === cons) {
      const b = bytes(x);
      parts.push(nf ? (b.length ? "(" + byteList(b) + ")" : "[]") : JSON.stringify(b.toString()));
    } else {
      const name = nf ? x.ctor : x.ctor.split(".").at(-1)!;
      if (!x.args.length) parts.push(name);
      else {
        parts.push("(", name);
        stack.push(")");
        for (let i = x.args.length - 1; i >= 0; i--) stack.push(x.args[i]!, " ");
      }
    }
  }
  return parts.join("");
}

/** What the definition says of one program: its verdict number, the moves left, the ending in AnTT's words with short names, and the two streams. */
export type Said = { code: number; left: number; end: string; out: Buffer; err: Buffer };
const short = (s: string) => s.replace(/(?<![\w-])[A-Za-z_][\w-]*\.(?=[A-Za-z])/g, "").replace(/\s+/g, " ").trim();

export function said(value: Value): Said {
  const r = report(value);
  return { ...r, end: short(showEnding(r.end, true)) };
}
/** As `antt nf` prints it, which yardstick.py reads too. */
export const written = (s: Said) => "(" + s.code + ", " + s.left + ", " + s.end + ", " + byteList(s.out) + ", " + byteList(s.err) + ")";
const bytesIn = (s: string) => Buffer.from((s.match(/\d+/g) ?? []).map(n => byte(Number(n))));
export function read(text: string): Said {
  const m = short(text).match(/^\((\d+), (\d+), (.*), ((?:\d+ ∷ )*\[\]), ((?:\d+ ∷ )*\[\])\)$/);
  if (!m) throw Error("No answer of the checker: " + text.slice(0, 100));
  return { code: Number(m[1]), left: Number(m[2]), end: m[3]!, out: bytesIn(m[4]!), err: bytesIn(m[5]!) };
}
const readable = (end: string) => end.replace(/\((?:\d+ ∷ )+\[\]\)|(?<=[\s(])\[\]/g, x => JSON.stringify(bytesIn(x).toString()));

/** What was written, without the numbers in `@world(T, 44590:44593)`. They count what Julia had defined before, so each host has its own. */
export const worldless = (x: Buffer) => x.toString("latin1").replace(/@world\((.*?), \d+:\d+\)/g, "@world($1, _)");

/** What the program should write, and how many moves it may take: read off the image and its runner. */
export type Wanted = { budget: number; out: Buffer; err: Buffer; note: string };
export function wanted(run: string, image: string, term: string): Wanted {
  const budget = Number(run.match(/told \(play (\d+) 0 /)?.[1]);
  const [, list, index] = run.match(new RegExp("^" + term + " = report \\w+ \\(nth (\\w+) (\\d+)\\)", "m")) ?? [];
  if (!Number.isSafeInteger(budget) || !list) throw Error("Unrecognized runner of " + term);
  // the exporter writes a list of tuples, each on a line of its own, and behind each its number and what it is
  const start = image.indexOf("\n" + list + " = ["), rest = image.slice(start, image.indexOf("\n]", start));
  const row = rest.split(/\n(?=  \()/)[Number(index) + 1];
  if (start < 0 || !row) throw Error("Missing " + list + " " + index);
  const fields: string[] = [];
  let depth = 0, begin = 0, i = 0;
  for (; i < row.length; i++) {
    if (row[i] === "(" && !depth++) begin = i + 1;
    if (row[i] === ")") depth--;
    if (depth ? depth === 1 && row[i] === "," : begin) {
      fields.push(row.slice(begin, i).trim());
      begin = i + 1;
      if (!depth) break;
    }
  }
  const stream = (s?: string) => {
    if (!s || !/^\(?(?:\d+ ∷ )*\[\]\)?$/.test(s)) throw Error("Bad reference of " + term);
    return bytesIn(s);
  };
  if (fields.length !== 4) throw Error("Bad reference tuple of " + term);
  return { budget, out: stream(fields[2]), err: stream(fields[3]), note: row.slice(i + 1).split("\n")[0]!.replace(/^,?\s*--\s*\d+ (?:# )?/, "").trim() };
}

export type Judged = { verdict: "right" | "stops" | "too long" | "differs" | "missing"; moves: number; reason: string };
export function judge(s: Said, want: Wanted): Judged {
  const moves = want.budget - s.left, end = readable(s.end), equal = s.out.equals(want.out) && s.err.equals(want.err);
  const say = (verdict: Judged["verdict"], reason = "") => ({ verdict, moves, reason });
  if (s.code > 4 || moves < 0 || (s.code === 3) !== (s.end === "none") && s.code !== 0) throw Error("Invalid answer " + s.code + ", " + s.left);
  if ((s.code === 1 && !equal) || (s.code === 4 && equal)) throw Error("The definition says " + s.code + ", and the bytes say otherwise");
  const stop = end.match(/^some \(stops \((\w+) (".*")\)\)$/s);
  if (stop) {     // what it had written has to be a beginning of what it should write
    const prefix = worldless(want.out).startsWith(worldless(s.out));
    return say(prefix ? "stops" : "differs", stop[1] + ": " + stop[2] + (prefix ? "" : " (different stdout prefix)"));
  }
  if (s.code === 0) return say("missing", "the image has no such program");
  if (s.code === 1) return say("right");
  if (s.code === 2) return say("differs", (s.out.equals(want.out) ? "writes the same, and ends otherwise: " : "ends otherwise: ") + end.slice(0, 200));
  if (s.code === 3) return say("too long", "not over after " + want.budget + " moves");
  if (worldless(s.out) === worldless(want.out) && worldless(s.err) === worldless(want.err)) return say("right", "but for the numbers of worlds");
  const [which, a, b] = s.out.equals(want.out) ? ["2", s.err, want.err] : ["1", s.out, want.out];
  let k = 0;
  while (k < a.length && k < b.length && a[k] === b[k]) k++;
  const near = (x: Buffer) => JSON.stringify(x.subarray(Math.max(0, k - 30), k + 60).toString());
  return say("differs", "at byte " + k + " of stream " + which + ": " + near(a) + ", rc1 " + near(b));
}

/** All of it for run.ts. The images of a sample have one program each. */
export function answer(project: string, id: string, value: Value) {
  const src = (name: string) => readFileSync(project + "/src/" + name + ".antt", "utf8");
  const s = said(value), want = wanted(src("Run" + id), src(id + "Image"), "answer"), { code, left, out, err } = s;
  const { verdict: raw, reason: detail, moves } = judge(s, want);
  let verdict: string = raw, reason = detail;

  // Four verdicts of the yardstick's table that were given by hand. `raw` keeps what the comparison says.
  if ((id === "U020" || id === "U022") && raw === "stops"
      && reason === 'gave_up: "this image has no method for the call, and rc1 may have one"') {
    verdict = "on purpose";
    reason = "`muladd` rounds once here (DECISIONS.md, 3), so another number is printed";
  }
  if ((id === "U021" || id === "U023") && code === 4
      && out.toString() === "2.0\n9221120237041090560\n" && want.out.toString() === "2.0\n9218868437227405313\n") {
    verdict = "on purpose";
    reason = "there is one NaN here, without a sign or a payload (DECISIONS.md, 3)";
  }
  return { id, code, left, budget: want.budget, moves, ending: readable(s.end), verdict, reason, raw, detail,
    out: out.toString(), err: err.toString(),
    ...(!Buffer.from(out.toString()).equals(out) && { outHex: out.toString("hex") }),
    ...(!Buffer.from(err.toString()).equals(err) && { errHex: err.toString("hex") }) };
}

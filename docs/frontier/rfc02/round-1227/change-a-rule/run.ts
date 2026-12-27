// Run a small batch. AnTT prints the checked terms. The existing evaluator
// takes those terms as data. It never sees a patched Julia or a changed image.
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { strict as assert } from "node:assert";
import { print, rootOf, type Program } from "../../evaluator/core";
import { antt, project } from "../../evaluator/find";
import { pack } from "../../evaluator/pack";
import { evaluate } from "../../evaluator/evaluate";
import { parse, read as saved, said, type Value } from "../../evaluator/answer";
import { pool, base, read, type Case } from "./lot";

const here = import.meta.dir;
const definition = resolve(here, "../../definition");
const bin = process.env.EVAL_BIN ?? resolve(here,
  "../../../plan-images/bazel-bin/docs/frontier/rfc02/evaluator/evaluator_unproved");
const modes = { oldRun: "none", lowRun: "(some Change.primitive)", opRun: "(some Change.ordinary)" };
export type Mode = keyof typeof modes;

export function prepare(path: string, cases: Case[]) {
  mkdirSync(path + "/src", {recursive: true});
  writeFileSync(path + "/antt-project.json", project("many", {julia: definition, own: here}));
  const roots: Program[] = [];
  const modules = ["Batch"];
  for (const c of cases) {
    const dir = c.dir + "/images/", id = c.id, name = id + "Image";
    modules.push(name, "Run" + id);
    copyFileSync(dir + name + ".antt", path + "/src/" + name + ".antt");
    const run = read(dir + "Run" + id + ".antt");
    const entry = run.match(/^answer = report \w+ \(nth (\w+) (\d+)\)/m);
    assert(entry && /told \(play 1000000 0 \[\] \[\] \(booted image f \[\]\)\)/.test(run), "Unknown entry " + id);
    // Retain the original answer, judge and host. Add three roots in
    // the same module so the private host and judge are exactly those used.
    let src = "use own.Change as Change\nuse own.Trial as Trial\n" + run;
    for (const [term, mode] of Object.entries(modes)) {
      src += "\nabbrev pub " + term + " : Trial.Result\n" + term + " = elim (nth " + entry[1] + " " + entry[2] + ") [\n" +
        "    none ↦ (0, none, [], [], [])\n" +
        "  | some row ↦ Trial.trial " + mode + " careful host 1000000 (booted image row.0 [])\n  ]\n";
      roots.push({ id, image: id, term });
    }
    writeFileSync(path + "/src/Run" + id + ".antt", src);
  }
  writeFileSync(path + "/src/Lib.antt", modules.map(x => "pub mod " + x + "\n").join(""));
  return roots;
}

// Decode only closed constructors. Preserve the full precision of both operands.
function unpack(v: Value) {
  assert(typeof v !== "string");
  return v;
}
function fields(v: Value, n: number) {
  const {ctor, args} = unpack(v);
  assert.equal(ctor, "#record:" + Array.from({length: n}, (_, i) => i).join(","));
  assert.equal(args.length, n);
  return args;
}
function list(x: Value) {
  const a: Value[] = [];
  for (;;) {
    const v = unpack(x);
    if (v.ctor === "std.List.Defs.[]") return a;
    assert.equal(v.ctor, "std.List.Defs.◌∷◌");
    a.push(v.args[0]);
    x = v.args[1];
  }
}
function nat(v: Value) {
  assert(typeof v === "string" && /^\d+$/.test(v));
  return v;
}
function small(v: Value) {
  const n = Number(nat(v));
  assert(Number.isSafeInteger(n));
  return n;
}
const text = (x: Value) => Buffer.from(list(x).map(small)).toString();
const mark = (x: Value) => fields(x, 2).map(small);

function event(v: Value) {
  const [left, o, type, width, a, b, r, regular, frames, before, after] = fields(v, 11);
  const op = text(o), ty = small(type), bits = small(width), signed = ty <= 17;
  assert(13 <= ty && ty <= 22 && bits === 8 * 2 ** ((ty - 13) % 5));
  const asWord = signed ? BigInt.asIntN : BigInt.asUintN;
  const value = (x: Value) => asWord(bits, BigInt(nat(x)));
  const x = value(a), y = value(b), wrapped = value(r);
  assert(["+", "-", "*"].includes(op));
  const exact = op === "+" ? x + y : op === "-" ? x - y : x * y;
  assert(exact !== wrapped && asWord(bits, exact) === wrapped, "Incorrect overflow");
  const stack = list(frames).map(site => {
    const [name, file, line, pc, home] = fields(site, 5);
    return {name: text(name), file: text(file), line: small(line), pc: small(pc), home: small(home)};
  });
  const tag = unpack(regular).ctor.split(".").at(-1);
  if (stack[0]?.home === 1 && stack[0]?.name === op) assert.equal(tag, "true", "Check Base method selection");
  assert(tag === "true" || tag === "false");
  const old = mark(before), raised = mark(after);
  assert.notDeepEqual(old, raised, "No witness of different successors");
  return { move: 1000001 - small(left), op, type: (signed ? "Int" : "UInt") + bits,
    x: String(x), y: String(y), wrapped: String(wrapped), ordinary: tag === "true", old, raised, stack };
}

function decode(v: Value) {
  const [left, end, out, err, events] = fields(v, 5);
  // Use the existing Report printer for endings and byte lists. Its verdict
  // field is not used here. Equality below is between actual runs.
  const s = said({ctor: "#record:0,1,2,3,4", args: ["0", left, end, out, err]});
  return {moves: 1000000 - s.left, end: s.end, out: s.out.toString("hex"), err: s.err.toString("hex"),
    events: list(events).reverse().map(event)};
}
export type Run = ReturnType<typeof decode>;
export type Runs = Record<Mode, Run>;

export function validate(c: Case, runs: Runs) {
  const {oldRun: old, lowRun: low, opRun: op} = runs;
  const then = saved(JSON.parse(read(base + "/answers/" + c.id + ".json")).out);
  assert.equal(then.code, 1);
  assert.equal(old.moves, c.moves);
  assert.equal(old.moves, 1000000 - then.left);
  assert.equal(old.end, then.end);
  assert.equal(old.out, then.out.toString("hex"));
  assert.equal(old.err, then.err.toString("hex"));
  for (const r of [low, op]) {
    const first = old.events.find(e => r === low || e.ordinary);
    assert.deepEqual(r.events[0], first);
    if (!first) assert.deepEqual(r, {...old, events: []});
  }
}

if (import.meta.main) {
  const [out, ...ids] = process.argv.slice(2);
  assert(out && ids.length && ids.length <= 8, "Expected output directory and one to eight IDs");
  const cases = ids.map(id => {
    const c = pool.find(c => c.id === id);
    assert(c, id);
    return c;
  });
  compute(out, cases);
}

export function compute(out: string, cases: Case[]) {
  mkdirSync(out, {recursive: true});
  const tmp = mkdtempSync(out + "/terms-");
  const roots = prepare(tmp, cases);
  console.log("Checking", cases.map(c => c.id).join(" "), tmp);
  console.log(print(antt(), tmp, tmp, roots));
  for (const c of cases) {
    const runs = {} as Runs;
    for (const p of roots.filter(p => p.id === c.id)) {
      const file = tmp + "/run.pack";
      pack(tmp + "/" + p.id + ".core", rootOf(p), file, tmp + "/shared.core");
      const {wire, ns} = evaluate(bin, [file, "--disable=0"], 90);
      const r = decode(parse(wire, JSON.parse(read(file + ".json")).ctors));
      runs[p.term as Mode] = r;
      console.log(c.id, p.term, r.moves, (ns / 1e9).toFixed(2), "s,", r.events.length, "events", r.events[0]?.move ?? "-");
    }
    validate(c, runs);
    if (c.id === "C004") {
      assert.deepEqual(runs.oldRun.events.map(e => e.op), ["+", "-", "*"]);
      assert(runs.oldRun.events.every(e => e.ordinary));
      for (const r of [runs.opRun, runs.lowRun]) assert(r.end.startsWith("some (uncaught (struct (named 62 empty)"));
    }
    writeFileSync(out + "/" + c.id + ".json", JSON.stringify(runs) + "\n");
  }
}

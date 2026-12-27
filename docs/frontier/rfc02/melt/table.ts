// Run both contracts on the same sequence of inputs. Compare the complete
// state after every move, including the zero-length prefix and all stops
// through 50. After the end, actually step both machines to check stasis.
import { strict as assert } from "node:assert";
import { appendFileSync, writeFileSync } from "node:fs";
import { type V, pair, num, zero, nil, equal, loadCode, field } from "./values";
import { type Bank, type Counts, run, stats } from "./counter";
import { tests, entries, input, stack } from "./check";
import { fill, size, ended } from "./baseline";
import { term, prepare, markers } from "./prepare";
import { type Method, samples, nested, result } from "./samples";
import { type Program, execute, parameter, specialise, start } from "./specialise";
import { audit, memoExample } from "./audit";

const path = process.env.STARTS ?? prepare();
const count = Number(process.env.SAMPLES ?? "1000");
assert(Number.isSafeInteger(count) && count > 0);
const file = process.env.EVAL_WORK + "/melt.jsonl";
tests();
memoExample();
const { root, size: code } = loadCode(term + "/step");

function compile(m: Method, top: boolean) {
  const pattern = fill(m.state, Array.from({ length: m.argc }, () => parameter(true)),
    parameter(), top ? nil : parameter(), parameter(true));
  const before = performance.now();
  const p = specialise(root, pair(zero, nil), pattern);
  const ms = Math.round(performance.now() - before);
  return { p, t: stats(), ms };
}
type Trial = ReturnType<typeof compile>;

function cursor(p: Program, state: V, bank: Bank = new Map()) {
  return { state, pc: start(p, state), resumes: 0, bank };
}
function advance(c: ReturnType<typeof cursor>, t: Counts) {
  const next = c.resumes ? undefined : execute(c.pc, t);
  if (next) c.state = next;
  else {
    c.resumes++;
    const v = run(root, input(c.state), t, undefined, c.bank);
    assert(v, "fallback did not answer");
    c.state = v;
  }
}

function depth(state: V) {
  let n = 0;
  for (let xs = stack(state); xs.a.n; xs = xs.b.b) n++;
  return n;
}

function measure(m: Method) {
  const deadline = performance.now() + 1200000;
  const bank: Bank = new Map(), fallback: Bank = new Map();
  const base = stats(), dispatch = stats();
  const selected = run(root, input(m.boot), dispatch, undefined, bank);
  assert(selected && equal(selected, m.state) && dispatch.defs > 0);
  assert(equal(m.state, fill(m.state, markers.slice(0, m.argc).map(num), m.state.a, nil)));
  const open = compile(m, false), top = compile(m, true);
  const called = nested(m, root, bank);
  const below = stack(called).b.b, height = depth(called);
  const caller = stats(), nestedBase = stats();
  let nestedMoves = 0, nestedChecked = 0, returnFallbacks = 0;
  let moves = 0, checked = 0, openFallback = 0, topFallback = 0;
  const after = stats();
  const inputs = samples(m.name, m.argc, count);
  let previous = m.state;
  for (const [trial, args] of inputs.entries()) {
    // Reuse allocations across short groups. Exercise nonempty maps
    // and nonzero counters without exposing either to specialisation.
    if (trial % 4 === 0) previous = m.state;
    const made = field(previous, 1).b.a.b.a;
    const initial = (tail = nil) => fill(m.state, args.map(num), previous.a, tail, made);
    let state = initial();
    const a = cursor(open.p, initial()), b = cursor(top.p, initial());
    for (let n = 0; ; n++) {
      if (!equal(a.state, state) || !equal(b.state, state))
        throw Error(m.name + " input " + args.join(",") + " diverged at " + n);
      checked++;
      const over = ended(state);
      if (n >= 50 && over) break;
      if (n >= 10000 || performance.now() > deadline) throw Error("time or move limit " + m.name);
      if (!over) moves++;
      const s = run(root, input(state), over ? after : base, undefined, bank);
      assert(s, m.name + " reference failed on trial " + trial);
      advance(a, over ? after : open.t);
      advance(b, over ? after : top.t);
      if (over) assert(equal(s, state));
      state = s;
    }
    result(m.name, args, state);
    openFallback += a.resumes;
    topFallback += b.resumes;
    // Replay the same input above a real suspended caller. Only charge
    // up to and including delivery (or unwind). Check the rest as well.
    let s = initial(below);
    const c = cursor(open.p, initial(below), fallback);
    let live = true;
    for (let n = 0; ; n++) {
      if (!equal(c.state, s)) throw Error(m.name + " nested input " + args.join(",") + " at " + n);
      nestedChecked++;
      if (n >= 50 && ended(s)) break;
      if (n >= 10000 || performance.now() > deadline) throw Error("nested limit " + m.name);
      const v = run(root, input(s), live ? nestedBase : after, undefined, bank);
      assert(v);
      advance(c, live ? caller : after);
      if (live) {
        nestedMoves++;
        const last = ended(v) || depth(v) < height;
        if (c.resumes && !last) throw Error("unexpected early fallback " + m.name);
        if (last && c.resumes) returnFallbacks++;
        live = !last;
      }
      s = v;
    }
    previous = state;
  }
  const summary = ({ p, t, ms }: Trial) => ({
    instructions: p.instructions, blocks: p.blocks, ms, reasons: p.reasons, kinds: audit(p), ...t,
  });
  return { name: m.name, states: size(m.state), count, moves, checked, dispatch, base,
    open: summary(open), top: summary(top), caller, nestedBase, nestedMoves, nestedChecked,
    openFallback, topFallback, returnFallbacks };
}

function show(r: ReturnType<typeof measure>) {
  const per = (n: number) => (n / r.moves).toFixed(2);
  const raw = r.nestedBase, avg = (n: number) => (n / r.nestedMoves).toFixed(2);
  const pairOf = (key: "ms" | "instructions") => r.open[key] + "/" + r.top[key];
  const reads = [avg(raw.code), avg(raw.defs), Math.round(raw.env / r.nestedMoves)].join("/");
  const fallbacks = [r.open, r.top].map(t => t.reasons.length ? "yes" : "no").join("/");
  console.log("| " + ["`" + r.name + "`", r.states, r.nestedMoves, Math.round(raw.ops / r.nestedMoves),
    reads, avg(r.caller.ops), per(r.open.ops), per(r.top.ops), pairOf("instructions"), pairOf("ms"),
    fallbacks, (r.caller.code + r.caller.defs) / count, r.checked, r.nestedChecked].join(" | ") + " |");
}

console.log("Step", code, "shared instructions.", count, "samples per method.", "States", path);
console.log("| method | nodes | moves | raw | code/defs/env | nested | empty | top | size | ms | fallback | reads/call | checked | nested checks |");
console.log("|---|" + "---|".repeat(13));
writeFileSync(file, "");
for (const m of entries(path)) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(m.name)) continue;
  const r = measure(m);
  show(r);
  appendFileSync(file, JSON.stringify(r) + "\n");
}
console.log("Totals in", file);

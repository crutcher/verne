// One graph, two caller contexts, a complete state comparison at every
// prefix. Only Core takes the move that can inspect the hidden stack.
import { strict as assert } from "node:assert";
import { type V, type Code, num, nil, one, zero, equal, field, loadCode, loadData, pair, cons } from "./values";
import { type Bank, stats, run, charge, markTables } from "./counter";
import { entries, stack, input } from "./check";
import { type Type, items, list, set, tag, record, value, argumentsOf, instantiate, verifyEntry, header,
  methodId, text, storage, types, vectorOf } from "./entry";
import { term } from "./prepare";
import { size, ended } from "./baseline";
import { lot } from "./draw";
import { samples, result, nested } from "./samples";
import { dispatch, exported } from "./pool";
import { type Program, callers, execute, start, specialise, parameter, checkedMap, cells } from "./specialise";
import { audit, unexpected } from "./audit";
import { examples } from "./inputs";

// An ordinary caller with a catch block. Step it into the call, so the
// saved scope, argument layout and dispatched method all come from Core.
// On success it returns the result. On a throw it returns the integer 77.
export function caught(root: Code, state: V, fn: V, args: V[], bank: Bank) {
  const literal = (v: V) => tag(2, v);
  const code = [
    tag(5, num(5), nil), tag(0, tag(1, list([fn, ...args].map(literal)))),
    tag(6, one), tag(4, tag(1, num(2))),
    tag(7, one), tag(4, literal(value("Int64", num(77)))),
  ];
  const body = record(nil, list(code), nil, zero, zero, nil, num(2), nil, list(code.map(() => one)));
  const world = field(stack(state).b.a, 6);
  const caller = record(body, one, nil, list(code.map(() => nil)), nil, nil, world, nil, nil, nil);
  const tasks = field(state, 6), row = tasks.b.a;
  let s = set(state, 6, cons(pair(row.a, pair(cons(caller, nil), row.b.b)), tasks.b.b));
  for (let i = 0; i < 2; i++) s = run(root, input(s), undefined, undefined, bank)!;
  assert(s && stack(s).b.b.a.n === 1n, "failed to reach suspended caller");
  assert(equal(s, instantiate(state, args, state.a, stack(s).b.b, zero)), "different suspended entry");
  return s;
}

export function compile(root: Code, state: V, ts: Type[], top = false, phase = "before") {
  const stores = !["before", "after"].includes(phase);
  const numeric = phase === "numeric";
  const lists = phase === "lists" || numeric;
  const wide = phase === "wide" || lists;
  const rows: [V, V][] = [];
  function bind(x: V, element: "Int64" | "UInt64") {
    const m = parameter();
    rows.push([x, header(parameter(), parameter(true), m, parameter(true), parameter(true), types[element])]);
    if (stores) rows.push([m, storage(parameter(), parameter(true), cells(element), types[element])]);
  }
  // The image can name a vector independently of the arguments. Check
  // its rows on the actual entry heap. Neither data nor length is fixed.
  if (wide) for (const row of items(state.a)) {
    for (const kind of ["Int64", "UInt64"] as const)
      if (equal(row.b.a, vectorOf(types[kind]))) bind(row.a, kind);
  }
  const globalRows = rows.length;
  const args = ts.map(t => {
    const x = parameter(t !== "Vector");
    if (phase !== "before" && t === "Vector") bind(x, "Int64");
    return value(t, x);
  });
  const pattern = instantiate(state, args,
    rows.length ? checkedMap(rows) : parameter(), top ? nil : callers(), parameter(true));
  const before = performance.now();
  const p = specialise(root, pair(zero, nil), pattern, { storage: stores, wide, lists, numeric });
  const ms = Math.round(performance.now() - before);
  return { p, ms, globalRows, instructions: p.instructions, blocks: p.blocks, reasons: p.reasons, kinds: audit(p) };
}

export function trace(stack: V) {
  const names: string[] = [];
  // The opaque tail is a parameter and has no pair of list fields.
  for (let xs = stack; xs.a?.n === 1n; xs = xs.b.b) {
    const frame = xs.b.a;
    names.push(text(frame.a.a) + "@" + field(frame, 1).n);
  }
  return names.reverse();
}

// Inspect all paths in breadth-first block order. Include those the
// samples never took. A stopped definition or host wait is not a return.
export function inspect(p: Program) {
  type Block = Program["entry"];
  const seen = new Set<Block>([p.entry]);
  const locations = new Map<string, number>();
  let first = "", deepest: string[] = [];
  for (const b of seen) {
    const chain = trace(stack(b.tree));
    const key = chain.join(" > ");
    locations.set(key, (locations.get(key) ?? 0) + 1);
    if (chain.length > deepest.length) deepest = chain;
    const stop = (why: string) => { first ||= why + " at " + chain.join(" > "); };
    if (ended(b.tree)) {
      const end = field(b.tree, 9).b;
      stop(end.a.n === 3n ? "definition stop " + text(end.b.a.b.a) : "other end " + end.a.n);
    }
    if (field(field(b.tree, 6).b.a.b, 1).a.n === 2n) stop("host request");
    function walk(path: Block["body"]) {
      const x = path.exit;
      if (x.tag === "case") x.arms.forEach(walk);
      if (x.tag === "next") seen.add(x.block);
      if (x.tag === "resume") stop(x.why);
    }
    walk(b.body);
  }
  assert.equal(seen.size, p.blocks);
  const [mostRepeated, variants] = [...locations].sort((a, b) => b[1] - a[1])[0];
  return { first, deepest, locations: locations.size, mostRepeated, variants };
}

// HARD=1: words at the edges and wide ones, malformed characters, longer
// vectors. COUNT sets how many. The blind count used the easy ones below.
const M = (1n << 64n) - 1n, H = 1n << 63n;
const edges = [0n, 1n, M, H, H - 1n, 63n, 64n, 65n, 1n << 32n, 12345678901234567n, M - 41n, H + 7n];
const chars = [0n, 0x41n << 24n, 0xC3A9n << 16n, 0xE282ACn << 8n, 0xF09F9880n, 0xFFn << 24n, 0x80n << 24n, 0xC0n << 24n];
let seed = 88172645463325252n;
const wide = () => { seed ^= seed << 13n & M; seed ^= seed >> 7n; seed ^= seed << 17n & M; return seed; };
function hard(ts: Type[], n: number) {
  return ts.map((t, i) => {
    if (t === "Bool") return BigInt((n >> i) % 2);
    if (t === "Char") return chars[n % chars.length];
    if (t === "Vector") return Array.from({ length: [7, 1, 12, 0, 3, 30][(n + i) % 6] }, wide);
    return n < 144 ? edges[(i % 2 ? Math.floor(n / 12) : n) % 12] : wide();
  });
}
export function example(ts: Type[], n: number) {
  if (process.env.HARD) return hard(ts, n);
  // Small natural words exercise lengths and bounds without asking
  // internal allocation helpers for an arbitrary number of bytes.
  const words = [1n, 2n, 0n, 3n, 4n, 7n, 5n, 6n];
  const lengths = [2, 0, 1, 4, 3, 1, 0, 2];
  return ts.map((t, i) => {
    if (t === "Bool") return BigInt(n % 2);
    if (t === "Char") return BigInt(32 + n) << 24n;
    if (t === "Vector") return Array.from({ length: lengths[(n + 2 * i) % 8] },
      (_, j) => BigInt.asUintN(64, BigInt(4 + i - j * 7)));
    return words[(n + i) % 8];
  });
}

export function measure(root: Code, index: number, phase = "before") {
  const bank: Bank = new Map(), replay: Bank = new Map();
  const original = index < 10 ? entries(process.env.STARTS!)[index] : undefined;
  const fresh = index >= 40;
  const pick = lot(fresh)[index - (fresh ? 40 : 10)];
  const selected = stats();
  function entry() {
    if (original) {
      const { boot, state, name, argc } = original;
      const s = run(root, input(boot), selected, undefined, bank);
      assert(s && equal(s, state) && selected.defs > 0);
      return { state, name, ts: Array<Type>(argc).fill("Int64"), fn: field(field(field(boot, 6).b.a.b, 1), 1) };
    }
    const boot = loadData(process.env.IMAGES + "/" + pick.suite);
    markTables(boot);
    const row = exported(pick.suite, boot).entries.get(pick.object)!;
    assert.equal(row.header, pick.header);
    const { state, args } = dispatch(root, boot, row.f!, pick.ts, bank);
    assert.equal(methodId(state), pick.object);
    verifyEntry(state, args);
    return { state: pair(boot.a, state.b), name: row.name, ts: pick.ts, fn: row.f! };
  }
  const { state, name, ts, fn } = entry();
  const { p, ...graph } = compile(root, state, ts, false, phase);
  const analysis = inspect(p);
  if (!analysis.first && !graph.kinds.handoff) analysis.first = "no handoff";
  const denied = unexpected(graph.kinds);
  if (denied) analysis.first ||= "residual instruction " + denied;
  const top = original ? compile(root, state, ts, true) : undefined;
  const fixed = original && stack(nested(original, root, bank)).b.b;
  const count = Number(original ? process.env.SAMPLES ?? 1000 : process.env.COUNT ?? 8);
  assert(Number.isSafeInteger(count) && count > 0);
  const inputs = original ? samples(name, ts.length, count) : [];
  const ending: Record<string, number> = {}, exceptions: Record<string, number> = {};
  const statsFor = () => ({ checked: 0, moves: 0, handoffs: 0, fallback: 0, lookups: 0,
    raw: stats(), prefix: stats(), last: stats(), guard: stats() });
  const empty = statsFor(), suspended = statsFor(), topCost = stats();
  let previous = state, traces = 0;
  const after = stats();
  for (let trial = 0; trial < count; trial++) {
    if (trial % 4 === 0) previous = state;
    const { args, heap } = argumentsOf(original ? previous : state, ts,
      original ? inputs[trial] : fresh && !process.env.HARD ? examples(ts, trial) : example(ts, trial),
      trial % 3 === 0, 100000 + trial * 100);
    const made = original ? field(previous, 1).b.a.b.a : zero;
    const initial = instantiate(state, args, heap, nil, made);
    for (const t of [empty, suspended]) {
      const isTop = t === empty;
      let s = isTop ? initial : fixed ? instantiate(state, args, heap, fixed, made)
        : caught(root, initial, fn, args, bank);
      const height = items(stack(s)).length;
      const cursor = start(p, s), other = isTop && top ? start(top.p, s) : undefined;
      assert(!cursor.declined, "entry shape mismatch");
      t.lookups += cursor.lookups;
      let actual = s, whole = s, live = true, compiling = true;
      for (let n = 0; ; n++) {
        if (!equal(actual, s) || other && !equal(whole, s))
          throw Error(name + " trial " + trial + " diverged at move " + n);
        t.checked++;
        const over = ended(s);
        if (n >= 50 && over) break;
        if (n >= (original ? 10000 : 2000)) {
          analysis.first ||= "sample move limit";
          break;
        }
        const raw = stats();
        const next = run(root, input(s), raw, undefined, bank);
        assert(next, "Core exhausted its fuel");
        if (over) assert(equal(s, next));
        if (other) whole = execute(other, over ? after : topCost)!;
        const end = field(next, 9);
        const escapes = ended(next) ? end.b.a.n === 0n || end.b.a.n === 2n : items(stack(next)).length < height;
        const cost = stats();
        const v = compiling ? execute(cursor, cost) : undefined;
        if (v) {
          assert(!escapes, "compiled across the boundary");
          charge(t.prefix, cost);
          actual = v;
        } else {
          if (compiling) {
            charge(t.guard, cost);
            if (cursor.handoff) {
              assert(escapes, "early handoff");
              if (isTop) assert.equal(end.b.a.n, cursor.handoff === "return" ? 0n : 2n);
              t.handoffs++;
            } else {
              assert(graph.kinds.resume, "unexpected exit");
              t.fallback++;
            }
          }
          compiling = false;
          actual = run(root, input(actual), after, undefined, replay)!;
        }
        if (live) {
          if (escapes) {
            if (isTop) {
              const how = end.b.a.n === 0n ? "return" : "throw";
              ending[how] = (ending[how] ?? 0) + 1;
              if (how === "throw") {
                const v = end.b.b.a;
                const ty = [10n, 11n, 12n].includes(v.a.n) ? v.b.a : undefined;
                const label = ty?.a.n === 0n ? text(items(field(next, 7).a)[Number(ty.b.a.n)].a) : "other";
                exceptions[label] = (exceptions[label] ?? 0) + 1;
              }
            } else if (!original && field(field(next, 6).b.a.b, 2).a.n) {
              const caught = field(field(next, 6).b.a.b, 2).b.a;
              assert.equal(items(field(caught, 1)).length, items(stack(s)).length);
              traces++;
            }
            charge(t.last, raw);
          } else {
            t.moves++;
            charge(t.raw, raw);
          }
          live = !escapes && !ended(next);
        }
        s = next;
      }
      if (isTop && original) { result(name, inputs[trial], s); previous = s; }
    }
  }
  for (const t of [empty, suspended]) {
    if (!analysis.first) {
      assert.equal(t.handoffs, count);
      assert.equal(t.fallback, 0);
      if (t.prefix.code + t.prefix.defs + t.guard.code + t.guard.defs) analysis.first = "table reads";
    }
  }
  assert.equal(empty.moves, suspended.moves);
  const comparison = top && { ms: top.ms, instructions: top.instructions, kinds: top.kinds, ...topCost };
  return { index, name, count, nodes: size(state), ...graph, ...analysis, comparison,
    empty, suspended, ending, exceptions, traces, dispatch: selected };
}

if (import.meta.main) {
  const { root } = loadCode(term + "/step");
  console.log(JSON.stringify(measure(root, Number(process.argv[2]), process.argv[3])));
}

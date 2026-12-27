// Inspect every arm, including ones the sample did not take. A graph
// with a resume can still enter the full move. Report native numbers
// separately to distinguish map writes and equality from table queries.
import { strict as assert } from "node:assert";
import { type Program, specialise, parameter, callers, start, execute } from "./specialise";
import { Op, code, loadCode, num, zero, nil, pair, equal } from "./values";
import { run, stats } from "./counter";
import { entries } from "./check";
import { term } from "./prepare";
import { startPath, fill } from "./baseline";

// No arbitrary native access, projection from an unknown tree or
// interpreter call is allowed in the successful instruction census.
const permitted = new Set(["pair", "prim", "case", "next", "copy", "handoff",
  "native3", "native9", "native20", "load", "store", "reload", "repeat", "round", "written", "identity"]);
export function unexpected(kinds: Record<string, number>) {
  return Object.keys(kinds).find(k => !permitted.has(k));
}

export function audit(p: Program) {
  type Block = Program["entry"];
  const seen = new Set<Block>([p.entry]), kinds: Record<string, number> = {};
  let instructions = 0;
  function add(key: string, n = 1) {
    instructions += n;
    kinds[key] = (kinds[key] ?? 0) + n;
  }
  function walk(path: Block["body"]) {
    for (const l of path.lines) add(l.op === "native" ? "native" + l.i : l.op);
    const x = path.exit;
    add(x.tag);
    if (x.tag === "case") x.arms.forEach(walk);
    if (x.tag === "next") {
      seen.add(x.block);
      add("copy", x.copies.length);
    }
  }
  for (const b of seen) walk(b.body);
  assert.equal(seen.size, p.blocks);
  assert.equal(instructions, p.instructions);
  return kinds;
}

// A closed remainder still leads to a residual branch. Only its actual
// arm can supply an answer, even when memo surrounds the whole decision.
export function memoExample() {
  const rem = code(Op.Seq, 0, code(Op.Left), code(Op.Prim, 4));
  const arms = code(Op.Split, 0, code(Op.Lit, 4), code(Op.Lit, 11));
  const body = code(Op.Seq, 0, code(Op.Fork, 0, rem, code(Op.Right)), arms);
  const root = code(Op.Memo, 0, body);
  for (const n of [5, 6]) {
    const fixed = pair(num(n), num(3));
    const program = specialise(root, fixed, zero);
    assert(program.skipped > 0);
    const cursor = start(program, zero);
    let s = zero;
    for (let i = 0; i < 3; i++) {
      s = run(root, pair(fixed, s))!;
      assert.equal(s.n, n === 5 ? 11n : 4n);
      assert(equal(execute(cursor, stats())!, s));
    }
  }
}

if (import.meta.main) {
  memoExample();
  const { root } = loadCode(term + "/step");
  for (const m of entries(startPath())) {
    for (const top of [false, true]) {
      const pattern = fill(m.state, Array.from({ length: m.argc }, () => parameter(true)),
        parameter(), top ? nil : callers(), parameter(true));
      const p = specialise(root, pair(zero, nil), pattern);
      console.log(m.name, top ? "top" : "prefix", p.blocks, p.instructions, JSON.stringify(audit(p)), "skipped", p.skipped);
    }
  }
}

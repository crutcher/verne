// Symbolically follow lowered instructions from one safe point to the next.
// Each test records the move that *produced* its Bool, possibly in a callee.
import { type Body, globalWord } from "./image";

type Int = { kind: "int"; rt: string; spec: string };
type Fn = { kind: "fn"; name: string; tag: string; id: number };
type Bool = { kind: "bool"; value: boolean };
type Test = { kind: "test"; at: number; rt: string; spec: string; negated: boolean; equality: boolean };
// An external path supplies both terms. The generated proof checks their agreement.
type Expression = { kind: "expression"; rt: string; spec: string };
export type Value = Expression | Int | Fn | Bool | { kind: "vector" };
export type Cell = { place: "sl" | "vs"; index: number; value: Value };
export type Guard = Test & { value: boolean };
export type Path = {
  start: number; end: number; moves: number; reserve: number; back?: Int | Expression;
  inputs: Map<string, Cell>; writes: Map<string, Cell>; guards: Guard[];
  sizeAt?: number; indexAt?: number; index?: string;
};
const word = (rt: string, spec = rt): Int => ({ kind: "int", rt, spec });
function global(name: string, home?: number): Fn {
  return { kind: "fn", name, ...globalWord(name, home) };
}

// Move prices include dispatch and return. Each is a conjecture until the
// reduction proof for the entire path checks against the selected method.
function call(name: string, a: Int, b: Int, n: number): [number, Int | Test] {
  const test = (offset: number, rt: string, spec: string, equality = false): Test => ({
    kind: "test", at: n + offset, rt, spec, negated: name === "!=", equality,
  });
  const x = a.spec, y = b.spec;
  switch (name) {
    case "+": return [4, word(`${a.rt}.wrapping_add(${b.rt})`, `(add ${x} ${y})`)];
    case "-": return [4, word(`${a.rt}.wrapping_sub(${b.rt})`, `(sub ${x} ${y})`)];
    case "*": return [4, word(`${a.rt}.wrapping_mul(${b.rt})`, `((${x} * ${y}) % (2 ^ 64))`)];
    case "&": return [4, word(`(${a.rt} & ${b.rt})`, `(bit_and ${x} ${y})`)];
    case ">>":
      if (y !== "1") throw Error("only the literal shift by one");
      return [228, word(`half(${a.rt})`, `(half ${x})`)];
    case ">": return [7, test(4, `slt64(${b.rt}, ${a.rt})`, `less ${y} ${x}`)];
    case "<": return [4, test(2, `slt64(${a.rt}, ${b.rt})`, `less ${x} ${y}`)];
    case "<=": return [4, test(2, `!slt64(${b.rt}, ${a.rt})`, `at_most ${x} ${y}`)];
    case "!=":
    case "==": {
      const ne = name === "!=";
      return [ne ? 12 : 4, test(ne ? 5 : 2, `${a.rt} == ${b.rt}`, `eqb ${x} ${y}`, true)];
    }
    default: throw Error(`no binary rule for ${name}`);
  }
}

function locate(s: string) {
  const cell = /^(slot|ssa) (\d+)$/.exec(s);
  if (!cell) throw Error(`operand ${s}`);
  const place = cell[1] === "slot" ? "sl" as const : "vs" as const;
  return { place, index: Number(cell[2]) - 1 };
}

export function paths(body: Body): Path[] {
  const { code } = body;
  const heads = new Set<number>();
  const cuts = new Set<number>();
  const calls = new Map<number, string>();
  const homes = new Map<number, number>();
  for (const [i, text] of code.entries()) {
    const go = /^goto(?:ifnot .*)? (\d+)$/.exec(text);
    if (go && Number(go[1]) <= i + 1) heads.add(Number(go[1]));
    const call = /call \[ ssa (\d+),/.exec(text);
    if (!call) continue;
    const target = code[Number(call[1]) - 1]!;
    const ref = /^eval \(arg \(global (\d+) '([^']+)'\)\)$/.exec(target);
    const name = ref?.[2], home = Number(ref?.[1]);
    if (!name) throw Error(`pc ${i + 1}: indirect call`);
    calls.set(i + 1, name);
    homes.set(i + 1, home);
    if (!["+", "-", "*", "&", ">>", ">", "<", "!=", "=="].includes(name) &&
        !(body.vector && (name === "length" || name === "<="))) {
      // A call to another method of this image goes through normal dispatch.
      if (home < 2) throw Error(`pc ${i + 1}: call to ${name}`);
      globalWord(name, home);
      cuts.add(i + 1);
    }
  }
  const starts = new Set(heads.size ? heads : [1]);
  for (const pc of cuts) starts.add(pc + 1);
  const out: Path[] = [];
  function trace(p: Path, pc: number, seen: Set<number>, tests: Map<string, Test>) {
    const finish = (back?: Int) => {
      if (tests.size) throw Error("unconsumed test result");
      if (!p.moves && !back) throw Error(`no path from pc ${pc}`);
      out.push({ ...p, end: pc, reserve: p.moves + Number(!!back), back });
    };
    function read(s: string): Int {
      const lit = /^lit \(bits Int64 (\d+)\)$/.exec(s);
      if (lit) return word(lit[1] + "u64", lit[1]!);
      const old = p.writes.get(s)?.value;
      if (old?.kind === "int") return old;
      if (old || tests.has(s)) throw Error(`pc ${pc}: expected integer ${s}`);
      const at = locate(s);
      const v = word(at.place + (at.index + 1));
      p.inputs.set(s, { ...at, value: v });
      return v;
    }
    while (true) {
      if (cuts.has(pc) || (heads.has(pc) && p.moves)) return finish();
      if (seen.has(pc)) throw Error(`unmarked cycle at pc ${pc}`);
      seen.add(pc);
      const s = code[pc - 1]!;
      const ret = /^return \((.+)\)$/.exec(s);
      if (ret) return finish(read(ret[1]!));
      const go = /^goto (\d+)$/.exec(s);
      if (go) { pc = Number(go[1]); p.moves++; continue; }
      const branch = /^gotoifnot \((.+)\) (\d+)$/.exec(s);
      if (branch) {
        const t = tests.get(branch[1]!);
        if (!t) throw Error(`pc ${pc}: missing test`);
        tests.delete(branch[1]!);
        for (const value of [true, false]) {
          const writes = new Map(p.writes);
          writes.set(branch[1]!, { ...locate(branch[1]!), value: { kind: "bool", value } });
          trace({ ...p, inputs: new Map(p.inputs), writes, moves: p.moves + 1,
            guards: [...p.guards, { ...t, value: value !== t.negated }] },
            value ? pc + 1 : Number(branch[2]), new Set(seen), new Map(tests));
        }
        return;
      }
      const stmt = /^(eval|assign (\d+)) \((.*)\)$/.exec(s);
      if (!stmt) throw Error(`pc ${pc}: ${s}`);
      const dest = stmt[2] ? "slot " + stmt[2] : "ssa " + pc;
      const rhs = stmt[3]!;
      const arg = /^arg \((.*)\)$/.exec(rhs);
      const fn = /^arg \(global (\d+) '([^']+)'\)$/.exec(rhs);
      let v: Value | Test;
      if (arg) {
        v = fn ? global(fn[2]!, Number(fn[1])) : read(arg[1]!);
        p.moves++;
      } else if (body.vector && calls.get(pc) === "length") {
        if (!/^call \[ ssa \d+, slot 2 \]$/.test(rhs) || p.sizeAt !== undefined)
          throw Error("expected one length of the vector argument");
        p.inputs.set("slot 2", { ...locate("slot 2"), value: { kind: "vector" } });
        p.sizeAt = p.moves + 3;
        p.moves += 6;
        v = word("size");
      } else if (body.vector && rhs.startsWith("call [ global 1 'getindex',")) {
        const index = /, slot 2, (ssa \d+|slot \d+) \]$/.exec(rhs);
        if (!index || p.indexAt !== undefined) throw Error("expected one vector subscript");
        p.index = read(index[1]!).spec;
        p.indexAt = p.moves;
        p.moves += 42;
        v = word("val");
      } else {
        const operands = /^call \[ (.+) \]$/.exec(rhs)?.[1]?.split(", ");
        if (!operands || operands.length !== 3) throw Error(`pc ${pc}: ${rhs}`);
        const key = operands[0]!;
        const target = global(calls.get(pc)!, homes.get(pc));
        if (!p.writes.has(key)) p.inputs.set(key, { ...locate(key), value: target });
        const [cost, result] = call(target.name, read(operands[1]!), read(operands[2]!), p.moves);
        p.moves += cost;
        v = result;
      }
      if (v.kind === "test") tests.set(dest, v);
      else p.writes.set(dest, { ...locate(dest), value: v });
      pc++;
    }
  }
  for (const start of starts) {
    trace({ start, end: start, moves: 0, reserve: 0, inputs: new Map(), writes: new Map(), guards: [] },
      start, new Set(), new Map());
    const rounds = out.filter(p => p.start === start && p.end === start && !p.back);
    for (const p of rounds) p.reserve = Math.max(...rounds.map(r => r.moves));
  }
  // A simple loop can hand its last test to the driver, as in jump's sum.
  const keep = out.filter(p => !(p.back && heads.size === 1 && out.length === 2 && !cuts.size));
  if (!keep.length || !body.slots || (!body.vector && (!body.method || !body.tag)))
    throw Error("no executable Method for this event");
  return keep;
}

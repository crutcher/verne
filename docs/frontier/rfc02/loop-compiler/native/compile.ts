// Compile the XStmt listings printed by bench/export.rt. The file name
// selects a listing. Nothing below reads a Julia expression or a test answer.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

class Decline extends Error {}
const jumpPattern = /^goto #(\d+)(?: if not (.+))?$/;

// Find the unique backedge. Cut it and discard edges that cannot lead
// to it. A return or an exit will fall back from the start of that lap.
function graph(text: string) {
  const code = ["", ...text.trimEnd().split("\n")];
  const next: number[][] = [[]];
  let head = 0;
  let tail = 0;
  for (let pc = 1; pc < code.length; pc++) {
    const line = code[pc]!;
    const go = jumpPattern.exec(line);
    if (!go) {
      next.push(/^(return |unreachable$)/.test(line) ? [] : [pc + 1]);
      continue;
    }
    const to = Number(go[1]);
    if (to < 1 || to >= code.length) throw new Decline("bad jump");
    if (to <= pc) {
      if (tail) throw new Decline("multiple backedges");
      [head, tail] = [to, pc];
    }
    next.push(go[2] ? [pc + 1, to] : [to]);
  }
  if (!tail) throw new Decline("no backedge");
  const leading = new Set([tail]);
  for (let pc = tail - 1; pc >= head; pc--) {
    if (next[pc]!.some(n => leading.has(n))) leading.add(pc);
  }
  if (!leading.has(head)) throw new Decline("backedge cannot repeat");

  // True arm before false arm. Both arms of a branch to its own
  // fallthrough have the same sequence and require only one replay.
  const all: number[][] = [];
  const todo = [[head]];
  while (todo.length) {
    const pcs = todo.pop()!;
    const pc = pcs.at(-1)!;
    if (pc === tail) {
      all.push(pcs);
      continue;
    }
    const arms = [...new Set(next[pc])].filter(n => leading.has(n));
    if (arms.length === 2) todo.push([...pcs, arms[1]!]);
    pcs.push(arms[0]!);
    todo.push(pcs);
  }
  return { code, head, all };
}

export function paths(text: string): number[][] {
  return graph(text).all;
}

type Kind = "Bool" | "Int" | "Nothing" | "Function";
type Expr = { name: string; kind?: Kind };
type Step = {
  pc: number; lines: string[]; test?: string; yes?: boolean;
  op?: string; left?: string; right?: string; boolEq?: boolean;
};
type Route = {
  pcs: number[]; fuel: number; need: number; steps: number;
  output: Map<number, Expr | null>; code: Step[];
};

// A function operand must come from an actual global lookup, never a
// scalar parameter. Other types are inferred from their uses.
function expect(value: Expr, kind: Kind) {
  if ((value.kind && value.kind !== kind) || (kind === "Function" && !value.kind)) {
    throw new Decline("incompatible types");
  }
  value.kind = kind;
}

// Symbolically follow one route. Values are names for immutable machine
// words, so even a read followed by an overwrite sees the right version.
// Only a read without an earlier assignment demands a value at entry.
function trace(code: string[], pcs: number[], live: Map<number, Expr>): Route {
  const output = new Map<number, Expr | null>();
  const ssa = new Map<number, Expr>();
  const route: Route = { pcs, output, fuel: pcs.length, steps: pcs.length, need: pcs.length, code: [] };

  function read(x: string): Expr {
    if (/^_[1-9]\d*$/.test(x)) {
      const slot = Number(x.slice(1));
      if (!Number.isSafeInteger(slot) || slot < 2) throw new Decline("slot index");
      const v = output.get(slot);
      if (v === null) throw new Decline("read after newvar");
      if (v) return v;
      if (!live.has(slot)) live.set(slot, { name: "in" + slot });
      return live.get(slot)!;
    }
    if (/^%[1-9]\d*$/.test(x)) {
      const v = ssa.get(Number(x.slice(1)));
      if (!v) throw new Decline("SSA read without definition on this path");
      return v;
    }
    const literal = /^Int64\((0x[0-9a-fA-F]{1,16})\)$/.exec(x);
    if (literal) return { name: literal[1] + "u64", kind: "Int" };
    if (x === "true" || x === "false") return { name: x, kind: "Bool" };
    if (x === "nothing") return { name: x, kind: "Nothing" };
    const global = /^(?:Main|Base)\.(\+|-|\*|&|\||<|>|==|%|div|<<|>>|>>>)$/.exec(x);
    if (global) return { name: global[1]!, kind: "Function" };
    throw new Decline("unsupported operand " + x);
  }

  function rhs(x: string, step: Step): Expr {
    const call = /^(%\d+|(?:Main|Base)\.[^ (]+)\(([^,]+), ([^,]+)\)$/.exec(x);
    if (!call) return read(x);
    const op = read(call[1]!);
    expect(op, "Function");
    const a = read(call[2]!);
    const b = read(call[3]!);
    const type = op.name === "==" && (a.kind === "Bool" || b.kind === "Bool") ? "Bool" : "Int";
    expect(a, type);
    expect(b, type);
    const [u, v] = [a.name, b.name];
    step.op = op.name;
    step.left = u;
    step.right = v;
    step.boolEq = type === "Bool";
    let body: string;
    let kind: Kind = "Int";
    switch (op.name) {
      case "+": body = `${u}.wrapping_add(${v})`; break;
      case "-": body = `${u}.wrapping_sub(${v})`; break;
      case "*": body = `${u}.wrapping_mul(${v})`; break;
      case "&": case "|": body = `${u} ${op.name} ${v}`; break;
      case "<<": body = `base::int64::shl(${u}, ${v})`; break;
      case ">>": body = `base::int64::sshr(${u}, ${v})`; break;
      case ">>>": body = `base::int64::ushr(${u}, ${v})`; break;
      case "==": body = `${u} == ${v}`; kind = "Bool"; break;
      case "<": case ">":
        if (op.name === ">") {
          // Body 128 in the pinned Base. Five listener turns at the
          // caller's remaining fuel, restored when the callee returns.
          route.steps += 5;
          route.need = Math.max(route.need, route.code.length + 5);
        }
        body = `${u}.cast_signed() ${op.name} ${v}.cast_signed()`;
        kind = "Bool";
        break;
      case "%":
        // The remainder by -1 is zero even for typemin. Avoid the
        // signed instruction which would trap on that quotient.
        step.lines.push(`if ${v} == 0 { break; }`);
        body = `if ${v} == u64::MAX { 0u64 } else { (${u}.cast_signed() % ${v}.cast_signed()).cast_unsigned() }`;
        break;
      case "div":
        step.lines.push(`if ${v} == 0 || (${u} == (1u64 << 63) && ${v} == u64::MAX) { break; }`);
        body = `(${u}.cast_signed() / ${v}.cast_signed()).cast_unsigned()`;
        break;
      default: throw new Decline("unsupported call");
    }
    const name = "v" + step.pc;
    step.lines.push(`let ${name} = ${body};`);
    return { name, kind };
  }

  for (const [i, pc] of pcs.entries()) {
    const line = code[pc]!;
    const step: Step = { pc, lines: [] };
    route.code.push(step);
    const go = jumpPattern.exec(line);
    const fresh = /^newvar _([1-9]\d*)$/.exec(line);
    const set = /^_([1-9]\d*) = (.+)$/.exec(line);
    if (go) {
      if (!go[2]) continue;
      const test = read(go[2]);
      expect(test, "Bool");
      if (Number(go[1]) !== pc + 1) {
        step.test = test.name;
        step.yes = pcs[i + 1] === pc + 1;
      }
    } else if (fresh) output.set(Number(fresh[1]), null);
    else if (set) output.set(Number(set[1]), rhs(set[2]!, step));
    else ssa.set(pc, rhs(line, step));
  }
  return route;
}

export function analyse(text: string) {
  const { code, head, all } = graph(text);
  const live = new Map<number, Expr>();
  const routes = all.map(pcs => trace(code, pcs, live));
  for (const [i, value] of live) {
    // An unconstrained word gets an Int guard. Preserve each guard
    // around the backedge, even on a route which never read the slot.
    value.kind ??= "Int";
    if (value.kind !== "Bool" && value.kind !== "Int") throw new Decline("non-scalar live-in");
    for (const { output } of routes) {
      const after = output.get(i);
      if (after === null) throw new Decline("newvar reaches backedge");
      if (after) expect(after, value.kind);
    }
  }
  return { head, live, routes };
}

type Loop = ReturnType<typeof analyse>;
const decline = "return (0, 0, 0)";
const args = "c: &XCode, bs: &Option<Vec<XCode>>, s: &mut State, budget: u64";
const triple = "(u64, u64, u64)";

function emit(id: number, { head, live, routes }: Loop): string {
  const keys = [...live.keys()].sort((a, b) => a - b);
  const lines: string[] = [];
  let indent = 0;
  function put(line: string) { lines.push("    ".repeat(indent) + line); }
  function enter(line: string) { put(line + " {"); indent++; }
  function leave() { indent--; put("}"); }

  // Share prefixes, including their tests. Only a leaf commits to a
  // backedge. An exit, division trap or partial budget breaks the loop
  // before any slot or counter changes.
  function tree(ids: number[], start: number) {
    const first = ids[0]!;
    const path = routes[first]!;
    for (let i = start; i < path.code.length; i++) {
      const step = path.code[i]!;
      for (const line of step.lines) put(line);
      if (!step.test) continue;
      const yes = ids.filter(id => routes[id]!.code[i]!.yes);
      const no = ids.filter(id => !routes[id]!.code[i]!.yes);
      if (yes.length && no.length) {
        enter(`if ${step.test}`);
        tree(yes, i + 1);
        indent--;
        enter("} else");
        tree(no, i + 1);
        leave();
        return;
      }
      put(`if ${yes.length ? "!" : ""}${step.test} { break; }`);
    }
    if (ids.length !== 1) throw Error("indistinguishable paths");
    put(`// PCs ${path.pcs.join(" ")}`);
    put(`if fuel < ${path.need} || left < ${path.steps} { break; }`);
    put("taken += 1;");
    enter(`last${first} = Saved${id}`);
    put(`seq: taken, before: fuel, after: fuel - ${path.fuel}, count: ${path.steps},`);
    for (const k of keys) put(`slot${k}: in${k},`);
    indent--;
    put("};");
    put(`fuel -= ${path.fuel};`);
    put(`left -= ${path.steps};`);
    for (const k of keys) {
      const v = path.output.get(k);
      if (v) put(`slot${k} = ${v.name};`);
    }
  }

  put("#[derive(Clone, Copy)]");
  enter(`struct Saved${id}`);
  put("seq: u64, before: u64, after: u64, count: u64,");
  for (const k of keys) put(`slot${k}: ${live.get(k)!.kind === "Int" ? "u64" : "bool"},`);
  leave();

  enter(`fn run${id}(${args}) -> ${triple}`);
  for (const k of keys) {
    enter(`let mut slot${k} = match s.m.frame.slots.get(${k - 1})`);
    put(`Some(Some(Value::${live.get(k)!.kind}(word))) => *word,`);
    put(`_ => ${decline},`);
    indent--;
    put("};");
  }
  enter(`let blank = Saved${id}`);
  put("seq: 0, before: 0, after: 0, count: 0,");
  for (const k of keys) put(`slot${k}: slot${k},`);
  indent--;
  put("};");
  const ids = routes.map((_, i) => i);
  for (const i of ids) put(`let mut last${i} = blank;`);
  put("let mut fuel = s.fuel;");
  put("let mut left = budget;");
  put("let mut taken = 0u64;");
  enter("loop");
  for (const k of keys) put(`let in${k} = slot${k};`);
  tree(ids, 0);
  leave();

  // Restore the last write to every slot and SSA cell in chronological
  // order. The last lap is always among these replays. Consecutive
  // replays may be far apart in both fuel and induction variables.
  put(`if taken == 0 { ${decline}; }`);
  put("let mut prior = 0u64;");
  put("let mut replayed = 0u64;");
  enter("while prior < taken");
  put("let mut pick = blank;");
  for (const i of ids) {
    put(`if prior < last${i}.seq && (pick.seq == 0 || last${i}.seq < pick.seq) { pick = last${i}; }`);
  }
  put("assert!(pick.seq > prior);");
  for (const k of keys) {
    put(`s.m.frame.slots[${k - 1}] = Some(Value::${live.get(k)!.kind}(pick.slot${k}));`);
  }
  put("s.fuel = pick.before;");
  put("assert!(s_listen(pick.count, room(), c, bs, s).is_none());");
  put(`assert!(s.code == 167 && s.pc == ${head} && s.fuel == pick.after);`);
  put("assert!(s.pending.is_none() && s.m.process.trace.is_empty());");
  put("prior = pick.seq;");
  put("replayed += pick.count;");
  leave();
  put("assert!(s.fuel == fuel);");
  put("(taken, budget - left - replayed, replayed)");
  leave();
  return lines.join("\n");
}

// Installation checks stay in the driver. The proved entry reads the frame.
function adapter(id: number, name: string): string {
  return `fn run${id}(${args}) -> ${triple} {
    let r = match entry::${name}_enter(room(), c, bs, s, u64::MAX, budget) {
        Some(row) => row,
        None => ${decline},
    };
    assert!(r.0);
    (u64::MAX - r.1, budget - r.2 - r.4, r.4)
}`;
}

export function compile(listings: string[], names?: string[]): string {
  const loops = new Map<number, Loop>();
  listings.forEach((text, id) => {
    try {
      loops.set(id, analyse(text));
    } catch (e) {
      if (!(e instanceof Decline)) throw e;
      console.error(`Loop ${id} declined (${e.message})`);
    }
  });
  const ids = [...loops.keys()];
  return `// Generated by native/compile.ts. Requires the immutable installation for this id.
use base::values::Value;
use eval::eval_ir::{room, s_listen, State};
use xir::XCode;

pub fn head(id: usize) -> usize {
    match id {
${ids.map(i => `        ${i} => ${loops.get(i)!.head},`).join("\n")}
        _ => 0,
    }
}

pub fn jump(id: usize, ${args}) -> ${triple} {
    if s.code != 167 || s.pc != head(id) || s.m.frame.at != 217 ||
        s.callers.len() >= room() || s.pending.is_some() || !s.m.process.trace.is_empty() ||
        !s.m.frame.excs.is_empty() || !s.m.frame.handlers.is_empty() {
        ${decline};
    }
    match id {
${ids.map(i => `        ${i} => run${i}(c, bs, s, budget),`).join("\n")}
        _ => (0, 0, 0),
    }
}

${ids.map(i => names ? adapter(i, names[i]!) : emit(i, loops.get(i)!)).join("\n\n")}
`;
}

if (import.meta.main) {
  const directory = resolve(process.argv[2] ?? resolve(import.meta.dir, "../bench/ir"));
  const rows = readFileSync(resolve(import.meta.dir, "../cases.tsv"), "utf8").trimEnd().split("\n");
  const listings = rows.slice(1).map(row => {
    const [name] = row.split("\t");
    return readFileSync(resolve(directory, name + ".txt"), "utf8");
  });
  process.stdout.write(compile(listings));
}

// Emit the word graph for the single-loop example. Constants are shared
// references, as in melt. The arena holds dynamic nodes in postorder.
// Local (0,n) means num n and (a+1,b) means pair a b. A child >= BASE
// names a row of constants.txt, using the same convention.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { type V, Kind, num, pair, field } from "../melt/values";
import { ended } from "../melt/baseline";
import { type Block, type Plan, type SetReg, hole, sink, slot } from "./sink";
import { cases, melt } from "./cases";
import { type Arg } from "./words";
import { wire } from "./inputs";

export const base = 1 << 30;
const out = process.env.EVAL_WORK!;
const arena = "Vec<(u64, u64)>";
const arg = (x: Arg) => typeof x === "number" ? "r" + x : x + "u64";
function expr(l: SetReg) {
  const a = arg(l.a), b = arg(l.b);
  switch (l.op) {
    case "mov": return a;
    case "add": return a + ".wrapping_add(" + b + ")";
    case "sub": return a + ".wrapping_sub(" + b + ")";
    case "signed": return "(" + a + " as i64) < (" + b + " as i64)";
    default: throw Error(l.op);
  }
}

export function emit() {
  const { root, methods } = cases(), m = methods.find(x => x.name === "s")!;
  const p = melt(root, m), graph = sink(p), one = sink(p, true);
  const constants: V[] = [], pool = new Map<V, number>(), rows: string[] = [];
  function closed(v: V): number {
    if (!pool.has(v)) {
      assert(!v.open && v.k !== Kind.Clos);
      const row = v.k === Kind.Num ? "0 " + v.n : (1 + closed(v.a)) + " " + closed(v.b);
      rows.push(row);
      pool.set(v, base + constants.push(v) - 1);
    }
    return pool.get(v)!;
  }
  const blocks = [...one.plans.keys()];
  function id(b: Block) {
    if (!blocks.includes(b)) blocks.push(b);
    return blocks.indexOf(b);
  }
  const live = (b: Block) => b.args.filter(x => hole(x) && x !== b.tree.a).map(x => slot(b, x));
  const regs = [...new Set(blocks.flatMap(live))];
  const lines = (xs: string[]) => xs.map(s => "    " + s.replaceAll("\n", "\n    ")).join("\n");
  function materialize(b: Block) {
    const code: string[] = [], local = new Map<V, number>();
    function ref(x: V): number {
      if (!x.open || x === b.tree.a) return closed(x.open ? m.state.a : x);
      if (!local.has(x)) {
        const row = hole(x) ? "0, r" + slot(b, x) : (1 + ref(x.a)) + ", " + ref(x.b);
        local.set(x, code.push("out.push((" + row + "));") - 1);
      }
      return local.get(x)!;
    }
    assert.equal(ref(b.tree), code.length - 1);
    const args = live(b).map(r => ", r" + r + ": u64").join("");
    return "fn save" + id(b) + "(out: &mut " + arena + args + ") {\n" + lines(code) + "\n}";
  }
  const save = (b: Block) => "save" + id(b) + "(out" + live(b).map(r => ", r" + r).join("") + ");";
  const assign = (l: SetReg) => arg(l.dst) + " = " + expr(l) + ";";
  function render(b: Block, t: Plan, exact: boolean): string {
    if (t.tag === "if") {
      assert.equal(t.test.length, 1);
      return "if " + expr(t.test[0]) + " {\n" + lines([render(b, t.yes, exact)]) +
        "\n} else {\n" + lines([render(b, t.no, exact)]) + "\n}";
    }
    const body: string[] = [];
    if (!exact) {
      const args = regs.map(r => live(b).includes(r) ? ", r" + r : ", 0").join("");
      const slow = [...(graph.restores.get(b) ?? []).map(assign),
        "return exact(out, " + id(b) + ", left" + args + ");"];
      body.push("if left < " + t.costs.length + " {\n" + lines(slow) + "\n}");
      if (!ended(t.to.tree)) body.push("left -= " + t.costs.length + ";");
    }
    for (const l of t.ops) {
      assert(l.op !== "put" && regs.includes(l.dst));
      body.push(assign(l));
    }
    if (exact) body.push("block = " + id(t.to) + ";");
    else if (ended(t.to.tree)) body.push(save(t.to), "return;");
    else if (t.to === b) body.push("continue;");
    else body.push(head(t.to));
    return body.join("\n");
  }
  function head(b: Block) {
    const t = graph.plans.get(b)!;
    const back = (x: Plan): boolean => x.tag === "if" ? back(x.yes) || back(x.no) : x.to === b;
    const s = render(b, t, false);
    return back(t) ? "loop {\n" + lines([s]) + "\n}" : s;
  }
  const [made, n] = live(p.entry);
  assert.equal(made, slot(p.entry, field(p.entry.tree, 1).b.a.b.a));
  assert.equal(live(p.entry).length, 2);
  const init = regs.map(r => "let mut r" + r + ": u64 = " + (r === n ? "n" : "0") + ";");
  const fast = "fn fast(n: u64, mut left: u64, out: &mut " + arena + ") {\n" +
    lines(["out.clear();", ...init, head(p.entry)]) + "\n}";
  const steps = [...one.plans].map(([b, t]) => id(b) + " => {\n" + lines([render(b, t, true)]) + "\n}");
  const params = regs.map(r => ", mut r" + r + ": u64").join("");
  const saves = blocks.map(b => id(b) + " => { " + save(b) + " }");
  const slow = "fn exact(out: &mut " + arena + ", mut block: u64, mut left: u64" + params + ") {\n" +
    lines(["while left > 0 {\n" + lines(["match block {\n" + lines([...steps, "_ => break,"]) +
      "\n}", "left -= 1;"]) + "\n}", "match block {\n" + lines([...saves, "_ => {}"]) + "\n}"]) + "\n}";
  const prelude = '//! Generated by print.ts. Run with bench.rt and the shared constant table.\n#![dialect(Rust)]\n#![targets("x86_64-linux")]';
  const code = [prelude, fast, slow, ...blocks.map(materialize), readFileSync(import.meta.dir + "/bench.rt", "utf8")];
  writeFileSync(out + "/main.rt", code.join("\n\n"));
  writeFileSync(out + "/constants.txt", rows.join("\n") + "\n");
  wire(m.state, 16, out + "/wire");
  return { fast, constants, root, m };
}

export function decode(s: string, constants: V[]) {
  const cells: V[] = [], items = s.trim().split(" ");
  const at = (id: number) => id >= base ? constants[id - base] : cells[id];
  for (let i = 0; i < items.length; i += 2) {
    const a = Number(items[i]), b = items[i + 1];
    cells.push(a === 0 ? num(BigInt(b)) : pair(at(a - 1), at(Number(b))));
  }
  return cells.at(-1)!;
}

if (import.meta.main) console.log(emit().fast);

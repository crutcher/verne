// Emit the same scalar plan for short stops and the fused plan for hot
// paths. Split off the last move so delivery can consume a saved state.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { field, loadCode, type Code } from "../melt/values";
import { term } from "../melt/prepare";
import { compile } from "../melt/measure";
import { ended } from "../melt/baseline";
import { type Block, type Plan, type SetReg, type Edge, sink, slot } from "../melt-sink/sink";
import { type Arg } from "../melt-sink/words";
import { type Sample, sample, timed } from "./cases";
import { Arena } from "./arena";
import { world } from "./world";

const out = process.env.EVAL_WORK!;
const indent = (lines: string[]) => lines.map(s => "    " + s.replaceAll("\n", "\n    ")).join("\n");
const arg = (x: Arg) => typeof x === "bigint" ? x + "u64" : x < 0 ? "tmp" + -x : "r" + x;
function expr(l: SetReg) {
  const a = arg(l.a), b = arg(l.b);
  switch (l.op) {
    case "mov": return a;
    case "add": case "plus": return a + ".wrapping_add(" + b + ")";
    case "sub": return a + ".wrapping_sub(" + b + ")";
    case "product": case "mul": return a + ".wrapping_mul(" + b + ")";
    case "rem": return a + " % " + b;
    case "quot": return a + " / " + b;
    case "xor": return a + " ^ " + b;
    case "clz": return a + ".leading_zeros() as u64";
    case "signed": return "((" + a + " as i64) < (" + b + " as i64)) as u64";
    case "lt": return "(" + a + " < " + b + ") as u64";
    case "eq": return "(" + a + " == " + b + ") as u64";
    default: throw Error("unknown op " + l.op);
  }
}
const assign = (l: Edge["ops"][number]) => {
  assert(l.op !== "put", "native calls must leave the heap unchanged");
  return (l.dst < 0 ? "let " : "") + arg(l.dst) + " = " + expr(l) + ";";
};
function result(b: Block) {
  const ending = field(b.tree, 9).b;
  assert.equal(ending.a.n, 0n);
  let x = ending.b.a;
  if (x.a.n === 11n) x = field(x, 2).b.a; // OneTo.stop
  assert(x.a.n === 10n || x.a.n === 12n);
  const bits = field(x, 2);
  return arg(bits.open ? slot(b, bits) : bits.n);
}

function generate(root: Code, m: Sample, all: Sample[], arena: Arena) {
  const i = m.index, code = i + 1;
  const { p } = compile(root, m.state, m.ts, true, "after");
  assert.deepEqual(p.reasons, []);
  const w = world(m, all, p, arena);
  const graph = sink(p, false, true), one = sink(p, true);
  assert(!graph.usesLog && !one.usesLog);
  const blocks = [...one.plans.keys()];
  const id = (b: Block) => arena.describe(b).id;
  const headers = w.vector ? ", h: &Header" : "";
  const init = (regs: Set<number>) => [...regs].filter(r => r >= 0)
    .map(r => "let mut r" + r + ": u64 = " + (w.bind.get(r) ?? "0") + ";");

  function branch(t: Plan, go: (e: Edge) => string): string {
    if (t.tag === "go") return go(t);
    return [...t.test.map(assign), "if " + arg(t.test.at(-1)!.dst) + " != 0 {",
      indent([branch(t.yes, go)]), "} else {", indent([branch(t.no, go)]), "}"].join("\n");
  }

  // Re-enter from the original input on a short budget. No writes or
  // observable effects precede this branch. One accepted move per tick.
  const steps: string[] = [], saves: string[] = [];
  for (const b of blocks) {
    const step = branch(one.plans.get(b)!, e => {
      assert.equal(e.costs.length, 1);
      return [...e.ops.map(assign), "block = " + id(e.to) + ";"].join("\n");
    });
    steps.push(id(b) + " => {\n" + indent([step]) + "\n}");
    saves.push(id(b) + " => {\n" + indent([arena.save(b, "true")]) + "\n}");
  }
  // Include temporaries allocated to break cycles between blocks.
  const declarations = (body: string) => {
    const used = new Set([...body.matchAll(/\br(\d+)\b/g)].map(x => Number(x[1])));
    return indent([...init(used), body]);
  };
  const scalar = [
    "let mut block: u64 = " + id(p.entry) + ";",
    "for _tick in 1..budget {", indent(["match block {", indent([...steps, "_ => unreachable!(),"]), "}"]), "}",
    "match block {", indent([...saves, "_ => unreachable!(),"]), "}", "(budget, block, 0)",
  ].join("\n");
  const cold = "#[inline(never)]\nfn exact" + i + "(s: &Call, heap: u64, budget: u64, out: &mut Buffer" +
    headers + ") -> Report {\n" + declarations(scalar) + "\n}";

  // The consumer reads the leaves of the state handed to it. The other
  // rows consist solely of pairs whose children are fixed by the shape.
  const deliveries = new Map<Block, string>();
  function deliver(b: Block, edge: Edge) {
    const t = edge.to;
    assert(ended(t.tree) && edge.costs.length === 1);
    const name = "deliver" + id(b);
    const ops = edge.ops.map(assign);
    const save = arena.save(t, "compact");
    const word = result(t);
    const body = [...ops, save, "(used + 1, " + id(t) + ", " + word + ")"].join("\n");
    const loads = arena.describe(b).leaves.map((x, j) => {
      const dst = x === b.tree.a ? "heap" : arg(slot(b, x));
      return "let mut " + dst + " = out[" + j + "].1;";
    });
    const live = new Set(arena.describe(b).leaves.map(x => slot(b, x)));
    for (const op of edge.ops) if (op.op !== "put" && op.dst >= 0 && !live.has(op.dst)) {
      loads.push("let mut r" + op.dst + ": u64 = 0;");
      live.add(op.dst);
    }
    deliveries.set(b, "#[inline(never)]\nfn " + name + "(out: &mut Buffer, used: u64, compact: bool) -> Report {\n" +
      indent([...loads, body]) + "\n}");
    const short = "if stage == 3 || stage == 9 {\n" + indent([...ops, "return (used + 1, 0, " + word + ");"]) + "\n}";
    return ["let used = budget - left;", short, "let compact = stage == 7 || stage == 8 || stage == 10;",
      arena.save(b, "compact"), "if left == 0 { return (used, " + id(b) + ", 0); }",
      "if stage == 4 {\n" + indent([...ops, "return (used, " + id(b) + ", " + word + ");"]) + "\n}",
      "return " + name + "(out, used, compact && stage != 10);"].join("\n");
  }
  function head(b: Block): string {
    let backward = false;
    const text = branch(graph.plans.get(b)!, e => {
      if (ended(e.to.tree)) return deliver(b, e);
      const n = e.costs.length;
      if (e.to === b) backward = true;
      const fallback = "return exact" + i + "(s, heap, budget, out" + (w.vector ? ", h" : "") + ");";
      return ["if left < " + n + " { " + fallback + " }", "left -= " + n + ";",
        ...e.ops.map(assign), e.to === b ? "continue;" : head(e.to)].join("\n");
    });
    return backward ? "loop {\n" + indent([text]) + "\n}" : text;
  }
  const hot = "#[inline(never)]\nfn method" + i +
    "(s: &Call, heap: u64, budget: u64, stage: u64, out: &mut Buffer" + headers + ") -> Report {\n" +
    declarations("let mut left = budget - 1;\n" + head(p.entry)) + "\n}";
  const [image, version, fn, sig] = w.key;
  const arm = code + " => {\n" + indent([
    "if s.image != " + image + " || s.world != " + version + " || s.func != " + fn +
      " || s.signature != " + sig + " || hit.object != " + w.object + " { return miss(); }",
    ...(w.vector ? ["let Some(h) = header(&book.headers, s.x) else { return miss(); };"] : []),
    "if budget == 0 {\n" + indent([w.saveBoot]) + "\n}",
    "if stage == 2 { return (0, 0, " + (w.vector ? "h.length" : "s.x") + "); }",
    "method" + i + "(s, heap, budget, stage, out" + (w.vector ? ", h" : "") + ")",
  ]) + "\n}";
  return { m, w, graph, p, hot, arm, functions: [hot, cold, ...deliveries.values()] };
}

export function emit() {
  const { root } = loadCode(term + "/step");
  const all = timed.map(i => sample(root, i));
  const arena = new Arena();
  const cases = all.map(m => generate(root, m, all, arena));
  const main = readFileSync(import.meta.dir + "/machine.rt", "utf8")
    .replace("// METHODS", indent(cases.map(c => c.arm)));
  writeFileSync(out + "/main.rt", [main, ...cases.flatMap(c => c.functions)].join("\n\n") + "\n");
  writeFileSync(out + "/constants.txt", arena.rows.join("\n") + "\n");
  writeFileSync(out + "/shapes.json", JSON.stringify(arena.shapes.map(s =>
    ({ id: s.id, leaves: s.leaves.length, pairs: s.pairs }))));
  return { root, arena, cases };
}
if (import.meta.main) for (const { m, w, p, graph } of emit().cases)
  console.log(m.index, m.name, w.key, w.entries, p.blocks, graph.plans.size);

// Annotate every residual path, including joins with unusual aliasing.
// Expand the cold pair builders separately so the loops fit on screen.
import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
import { type V } from "../melt/values";
import { type Arg } from "./words";
import { sink, hole, slot, pc, terminal, type Block, type Plan, type SetReg } from "./sink";
import { cases, melt } from "./cases";

const name = (x: Arg) => typeof x === "number" ? x < 0 ? "t" + -x : "r" + x : String(BigInt.asIntN(64, x));
function word(l: SetReg) {
  const a = name(l.a), b = name(l.b);
  if (l.op === "clz") return name(l.dst) + " = clz " + a;
  const op = { mov: "", add: "+", sub: "-", signed: "<s", eq: "==", lt: "<u", plus: "+", cmp: "cmp",
    minus: "-", mul: "*", product: "*%", quot: "/", rem: "%", xor: "^", log: "log" }[l.op];
  return name(l.dst) + " = " + a + (op ? " " + op + " " + b : "");
}
export function listing(graph: ReturnType<typeof sink>) {
  const { plans, restores } = graph;
  const blocks = [...plans.keys()], text: string[] = [], cold: string[] = [];
  const id = (b: Block) => {
    if (!blocks.includes(b)) blocks.push(b);
    return blocks.indexOf(b);
  };
  const constants = new Map<V, number>();
  function materialize(b: Block) {
    const rows: string[] = [], built = new Set<V>();
    function ref(x: V): string {
      if (!x.open) {
        if (!constants.has(x)) constants.set(x, constants.size);
        return "k" + constants.get(x);
      }
      const dst = name(slot(b, x));
      if (!built.has(x) && !hole(x)) {
        built.add(x);
        rows.push("  " + dst + " = pair " + ref(x.a) + " " + ref(x.b));
      }
      return dst;
    }
    const root = ref(b.tree);
    cold.push("M" + id(b) + "  # k is a shared constant. r names a register.", ...rows,
      terminal(b) ? "  return " + root : "  # Exact now starts on " + root + " at the old block.", "");
    return rows.length;
  }
  for (const b of blocks) {
    const i = id(b), pairs = materialize(b);
    if (terminal(b)) {
      text.push("M" + i + "  build " + pairs + " pairs and return", "");
      continue;
    }
    function walk(t: Plan, tests: number, pad: string) {
      if (t.tag === "if") {
        for (const l of t.test) text.push(pad + word(l) + "   # C comparison");
        text.push(pad + "branch " + name(t.test.at(-1)!.dst) + "   # C branch, true then false");
        walk(t.yes, tests + t.test.length + 1, pad + "  ");
        text.push(pad + "else");
        walk(t.no, tests + t.test.length + 1, pad + "  ");
        return;
      }
      const k = t.costs.length, old = t.costs.reduce((a, b) => a + b);
      const dest = (terminal(t.to) ? "M" : "H") + id(t.to);
      text.push(pad + "# " + k + " moves, " + old + " -> " + (tests + t.ops.length + 4),
        pad + "# Before by move  " + t.costs.join(" "),
        pad + "t1 = left <u " + k + "   # budget",
        pad + "if t1 goto X" + i + "   # exact stop",
        pad + "left -= " + k + "   # count once");
      for (const l of t.ops) {
        assert(l.op !== "put");
        const comment = terminal(t.to) ? "exit state" : l.op === "mov" ? "register transfer" : "C arithmetic";
        text.push(pad + word(l) + "   # " + comment);
      }
      text.push(pad + "jump " + dest + (terminal(t.to) ? "   # exit" : "   # C control flow"));
    }
    text.push("H" + i + "  # pc " + pc(b));
    walk(plans.get(b)!, 0, "  ");
    text.push("X" + i + "  # short budget");
    for (const l of restores.get(b) ?? []) text.push("  " + word(l) + "   # recover old statement value");
    text.push("  build " + pairs + " pairs (M" + i + "), then run the original graph for the remaining moves", "");
  }
  return { text: text.join("\n"), cold: cold.join("\n") };
}
if (import.meta.main) {
  const { root, methods } = cases();
  for (const m of methods.slice(0, 2)) {
    const { text, cold } = listing(sink(melt(root, m)));
    console.log(m.name + "\n" + text);
    writeFileSync(process.env.EVAL_WORK + "/" + m.name + ".pairs", cold + "\n");
  }
}

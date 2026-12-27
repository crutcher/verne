// A descriptive split, never consulted by the compiler. Count the union
// of dynamic stacks containing a printing or writing method. Recursive
// calls and multiple methods on the same stack do not multiply the cost.
import type { Graph } from "../reopen/graph";
export const outputName = /^(?:print|println|show|showerror|write|unsafe_write)$/;

export function ancestry(g: Graph) {
  const output = new Map<number, boolean>();
  return (frames: number) => {
    let depth = 0, first = 0;
    for (let f = frames; g.arity(f); f = g.get(f, 1)) {
      depth++;
      if (first) continue;
      const body = g.get(g.get(f, 0), "body");
      if (!output.has(body)) output.set(body, outputName.test(g.text(g.get(body, "name"))));
      if (output.get(body)) first = depth;
    }
    return { depth, first };
  };
}

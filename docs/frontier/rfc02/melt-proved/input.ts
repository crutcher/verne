// Write one method for bench. Everything before the ticket list is the
// graph, except for rows interned only when we write the certificate.
// Report the extra bytes with those rows and all count changes included.
import { Graph } from "../one-evaluator/graph";
import { type Code, type V, Kind, Op, pair, zero, one } from "../melt/values";
import { term } from "../melt/prepare";
import { type Body, type Run, cited, isReg, program as compiled } from "./emit";

// A batch of independent graphs can share the parsing of a fixed step.
// Copy all three tables before interning anything specific to a graph.
export function parseStep() {
  const graph = new Graph(), step = graph.codeId(term + "/step");
  return { graph, step };
}

export function wire({ root, q: quiet, made: { blocks, tickets } }: Omit<ReturnType<typeof compiled>, "name">,
                     base?: ReturnType<typeof parseStep>) {
  const { bank: used, number } = cited(blocks, tickets);

  const graph = new Graph(), step = base ? base.step : graph.codeId(term + "/step");
  if (base) {
    graph.code = base.graph.code.slice();
    graph.data = base.graph.data.slice();
    graph.pool = new Map(base.graph.pool);
  }
  if (root.id !== step) throw Error("Different step tables");
  function code(c: Code): number {
    if (c.id >= 0) return c.id;
    // A successful Give constructs a new closure with this body.
    switch (c.op) {
      case Op.Left: case Op.Right: return graph.intern("C", String(c.op)).n;
      case Op.Applied: return graph.intern("C", [c.op, code(c.p), code(c.q)].join(" ")).n;
      default: throw Error("Unexpected new instruction");
    }
  }

  const values = new Map<V, number>();
  function value(v: V): number {
    if (v.open) throw Error("Value has registers");
    const id = values.get(v);
    if (id !== undefined) return id;
    const row = v.k === Kind.Num ? [0, v.n] :
      v.k === Kind.Pair ? [1, value(v.a), value(v.b)] : [2, code(v.c), value(v.a)];
    const n = graph.intern("V", row.join(" ")).n;
    values.set(v, n);
    return n;
  }

  const nodes = new Map<V, number>(), rows = new Map<string, number>();
  function tree(v: V): number {
    const id = nodes.get(v);
    if (id !== undefined) return id;
    const row = (!v.open ? [0, value(v)] : isReg(v) ? [v.natural ? 1 : 2, v.i] :
      v.k === Kind.Pair ? [3, tree(v.a), tree(v.b)] : [4, code(v.c), tree(v.a)]).join(" ");
    if (!rows.has(row)) rows.set(row, rows.size);
    const n = rows.get(row)!;
    nodes.set(v, n);
    return n;
  }

  const word = (v: V) => isReg(v) ? [1, v.i] : [0, value(v)];
  function body(b: Body, out: number[]) {
    switch (b.tag) {
      case "leave": out.push(0); break;
      case "jump":
        out.push(1, b.moves.length, b.block.index, b.ns.length, ...b.ns.flatMap(word), b.vs.length, ...b.vs.map(tree));
        break;
      case "down":
        out.push(2, b.from, b.to);
        body(b.yes, out);
        body(b.no, out);
        break;
      case "line": {
        const l = b.line;
        switch (l.tag) {
          case "arith": out.push(3, l.to, l.op, ...word(l.a), ...word(l.b)); break;
          case "scan": out.push(4, l.to, l.op, tree(l.e)); break;
          case "unpair": out.push(5, l.from, l.l, l.r); break;
          case "unnum": out.push(6, l.from, l.to); break;
          case "verify": out.push(7, l.op, tree(l.e), tree(l.expected)); break;
        }
        body(b.rest, out);
      }
    }
  }

  function trace(t: Run, bank: number, out: number[]) {
    // The reader conses the answers. Debts already arrive newest first.
    out.push(100000, t.answers.length);
    for (const a of t.answers.toReversed()) {
      if (a) out.push(1, tree(a));
      else out.push(0);
    }
    out.push(t.hints.length);
    for (const d of t.hints.toReversed()) {
      if (!d || d === "decide") out.push(0);
      else if ("ticket" in d) out.push(1, bank - 1 - number.get(d.ticket)!); else if (d.scan) out.push(2, d.at);
      else if (d.cast === undefined) out.push(3, d.at);
      else out.push(4, d.cast, d.at);
    }
  }

  function plan(b: Body, out: number[]) {
    switch (b.tag) {
      case "line": plan(b.rest, out); break;
      case "leave": out.push(0); break;
      case "jump":
        if (b.premises.length !== b.block.facts.length) throw Error("Incomplete jump evidence");
        out.push(1, b.moves.length);
        for (const m of b.moves) trace(m, used.length, out);
        out.push(b.premises.length, ...b.premises);
        break;
      case "down": out.push(2); plan(b.yes, out); plan(b.no, out);
    }
  }

  const q = value(quiet);
  const program = blocks.map(b => {
    const out = [tree(b.state), b.facts.length];
    for (const f of b.facts.toReversed()) {
      if (f.tag !== "row") throw Error("Only lookup premises have a wire form");
      out.push(tree(pair(pair(zero, f.k), f.heap)), tree(pair(one, f.value)));
    }
    body(b.body, out);
    return out.join(" ");
  });
  function prefix() {
    return [graph.code.length, ...graph.code, graph.data.length, ...graph.data, step, q,
      rows.size, ...rows.keys(), blocks.length, ...program].join("\n") + "\n";
  }
  const bytes = Buffer.byteLength(prefix());
  const bank = used.map((t, i) => {
    const out = [code(t.code), tree(t.env), tree(t.value)];
    trace(t, i, out);
    return out.join(" ");
  });
  const plans = blocks.map(b => {
    const out: number[] = [];
    plan(b.body, out);
    return out.join(" ");
  });
  const header = prefix();
  const data = header + [used.length, ...bank, plans.length, ...plans].join("\n") + "\n";
  return { data, graph: bytes, certificate: Buffer.byteLength(data) - bytes, extraRows: Buffer.byteLength(header) - bytes };
}

if (import.meta.main) {
  const name = process.argv[2];
  if (!name) throw Error("Expected a method name");
  const p = compiled(name, false);
  const { data, ...metrics } = wire(p);
  console.error(JSON.stringify({ name, blocks: p.made.blocks.length, ...metrics }));
  process.stdout.write(data);
}

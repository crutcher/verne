// Select word instructions. Leave a proof obligation about the original
// arithmetic, including unbounded intermediate values, for each path.
import { strict as check } from "node:assert";
import { type Block, type Body, type Word } from "./wire";
import { names } from "./graph";

export type Expr = { rt: string; term: string };
type Raw = Expr | { op: string; a: Raw; b: Raw };
export type Jump = { cost: number; to: number; args: Expr[] };
export type Compare = { test: Expr; a: Expr; b: Expr; yes: Jump; no: Jump };
export type Decision = Jump | Compare | { test: Expr; equal: Jump; other: Compare };
export const branches = (p?: Decision): Jump[] => !p ? [] : "other" in p ? [p.equal, p.other.yes, p.other.no] :
  "test" in p ? [p.yes,p.no] : [p];
const W = 1n << 64n;
function literal(x: bigint): Expr {
  return { rt: x + "u64", term: String(x) };
}
function word(e: Raw): Expr {
  if ("term" in e) {
    check(!/^\d+$/.test(e.term) || BigInt(e.term) < W);
    return e;
  }
  check(e.op === "modN" && "term" in e.b && e.b.term === String(W));
  const op = e.a;
  check("op" in op && (op.op === "addN" || op.op === "mulN"));
  const x = word(op.a);
  if (op.op === "addN" && "op" in op.b && op.b.op === "subN" &&
      "term" in op.b.a && op.b.a.term === String(W)) {
    const y = word(op.b.b);
    return { term: `((${x.term} + (W - ${y.term})) % W)`, rt: `${x.rt}.wrapping_sub(${y.rt})` };
  }
  const y = word(op.b), mul = op.op === "mulN";
  return { term: `((${x.term} ${mul ? "*" : "+"} ${y.term}) % W)`,
    rt: `${x.rt}.wrapping_${mul ? "mul" : "add"}(${y.rt})` };
}

export function select(block: Block): Decision | undefined {
  if (block.body.tag === "leave") return;
  const vars = new Map<number, Raw>(names(block).map((x,i) => [i+1,{ rt: x, term: x }]));
  function read(x: Word): Raw {
    if (typeof x === "bigint") return literal(x);
    const v = vars.get(x);
    if (!v) throw Error("word expected in register " + x);
    return v;
  }
  function reduce(b: Body): Exclude<Body,{tag:"arith"}> {
    while (b.tag === "arith") {
      vars.set(b.r, {op: b.op, a: read(b.a), b: read(b.b)});
      b = b.rest;
    }
    return b;
  }
  function jump(b: Body): Jump {
    const j = reduce(b);
    check(j.tag === "jump");
    return {cost:j.cost, to:j.to, args:j.args.slice(1).map(x => word(read(x)))};
  }
  let top = reduce(block.body);
  if (top.tag === "jump") return jump(top);
  const eq = top.tag === "equal" ? top : undefined;
  if (eq) {
    check(eq.rest.tag === "down" && eq.rest.a === eq.value);
    top = reduce(eq.rest.zero);
  }
  check(top.tag === "down" && top.succ.tag === "down" && top.succ.succ.tag === "down");
  const op = read(top.a);
  check("op" in op && op.op === "cmpN");
  const a = "term" in op.a ? literal(BigInt(op.a.term)-1n) : word(op.a.a);
  const b = word(op.b);
  const test = {term: `(ltb ${a.term} ${b.term})`,rt: `${a.rt} < ${b.rt}`};
  const other = { test, a, b, yes: jump(top.zero), no: jump(top.succ.succ.zero) };
  if (!eq) return other;
  check(eq.rest.tag === "down");
  const [x,y] = eq.regs.map(r=>word(read(r)));
  return {test: {rt: `${x.rt} == ${y.rt}`, term: `(eqb ${x.term} ${y.term})`}, equal: jump(eq.rest.succ), other};
}

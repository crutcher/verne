// What the residual instructions of a move are, how many there'd be if a
// scan of a map or list cost its length, and how much of the code ran.
// bun cost.ts PATH. HIDE=1 also hides the serial numbers, the published
// places, the free address, other makers, other tasks and caught exceptions.
import { specialise, parameter, start, type Program } from "./specialise";
import { type V, loadCode, num, zero, nil, pair, field, calc, isPair } from "./values";
import { entries } from "./check";
import { term } from "./prepare";
import { startPath, fill, ended } from "./baseline";
import { samples } from "./samples";
import { shortcut } from "./native";

const { root } = loadCode(term + "/step");
const count = Number(process.env.SAMPLES ?? "1000");
type Path = Program["entry"]["body"];
function length(x: V) { let n = 0; while (isPair(x) && isPair(x.b)) { n++; x = x.b.b; } return n; }
function set(v: V, i: number, x: V): V { return i ? pair(v.a, set(v.b, i - 1, x)) : pair(x, v.b); }
function hide(s: V) {
  s = set(set(set(set(s, 2, parameter()), 3, parameter(true)), 4, parameter()), 5, parameter(true));
  const makers = field(s, 1), tasks = field(s, 6), row = tasks.b.a;
  s = set(s, 1, pair(makers.a, pair(makers.b.a, parameter())));
  return set(s, 6, pair(tasks.a, pair(pair(row.a, set(row.b, 2, parameter())), parameter())));
}

for (const m of entries(startPath()!)) {
  const open = fill(m.state, Array.from({ length: m.argc }, () => parameter(true)), parameter(), nil, parameter(true));
  const p = specialise(root, pair(zero, nil), process.env.HIDE ? hide(open) : open);
  if (p.reasons.length) {
    console.log(m.name, "doesn't melt:", p.reasons.join(", "), "after", p.blocks, "blocks,", p.instructions, "instructions");
    continue;
  }
  const kinds: Record<string, number> = {}, hit = new Set<Path>();
  const add = (k: string, n = 1) => { kinds[k] = (kinds[k] ?? 0) + n; };
  let moves = 0, scanned = 0, heap = 0, previous = m.state;
  for (const [trial, args] of samples(m.name, m.argc, count).entries()) {
    if (trial % 4 === 0) previous = m.state;
    let s = fill(m.state, args.map(num), previous.a, nil, field(previous, 1).b.a.b.a);
    const c = start(p, s), regs = c.args;
    const get = (r: V | number) => typeof r === "number" ? regs[r] : r;
    for (; !ended(s); moves++) {
      let q = c.block.body;
      for (;;) {
        hit.add(q);
        for (const l of q.lines) {
          const a = get(l.a), b = get(l.b);
          add(l.op);
          if (l.op === "pair") regs[l.dst] = pair(a, b);
          else if (l.op === "prim") regs[l.dst] = num(calc(l.i, a.n, b.n));
          else if (l.op === "native") {
            const n = length(a.b);
            scanned += n;
            if (l.i === 20) heap = Math.max(heap, n);
            regs[l.dst] = shortcut(l.i, a)!;
          } else regs[l.dst] = l.op === "left" ? a.a : a.b;
        }
        const x = q.exit;
        add(x.tag);
        if (x.tag === "resume") throw Error("resume");
        if (x.tag === "case") { q = x.arms[Math.min(Number(get(x.test).n), x.arms.length - 1)]; continue; }
        s = get(x.result);
        for (const [dst, src] of x.copies) regs[dst] = regs[src];
        add("copy", x.copies.length);
        c.block = x.block;
        break;
      }
    }
    previous = s;
  }
  let ran = 0, all = 0;
  const blocks = new Set([p.entry]);
  function walk(q: Path) {
    const n = q.lines.length + 1 + (q.exit.tag === "next" ? q.exit.copies.length : 0);
    all += n;
    if (hit.has(q)) ran += n;
    if (q.exit.tag === "case") q.exit.arms.forEach(walk);
    if (q.exit.tag === "next") blocks.add(q.exit.block);
  }
  for (const b of blocks) walk(b.body);
  const per = (n: number) => (n / moves).toFixed(2), total = Object.values(kinds).reduce((a, b) => a + b, 0);
  console.log(m.name, per(total), "a move:", Object.entries(kinds).filter(k => k[1]).map(([k, n]) => k + " " + per(n)).join(", ") +
    "; scans by length", per(total - (kinds.native ?? 0) + scanned) + (heap ? ", maps up to " + heap : "") +
    ";", all, "instructions,", Math.round(100 * ran / all) + "% ran");
}

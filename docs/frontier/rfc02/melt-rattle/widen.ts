// Extend the specialiser in a scratch copy. This is search. The unmodified
// checker must still accept the entire result, including the new jumps.
import { readFileSync, writeFileSync } from "node:fs";

export function widen(path: string) {
  let source = readFileSync(path, "utf8");
  function edit(old: string, replacement: string) {
    if (source.split(old).length !== 2) throw Error("unexpected emitter at " + old);
    source = source.replace(old, replacement);
  }
  // A scan or a nested loop can leave many patterns at the next statement.
  // Cut the path at a backwards goto target in the same frame.
  edit("heads?: Set<string>", "heads?: Set<string> | ((s: V) => boolean)");
  edit("!heads.has(shape(at, []).place)", "!(typeof heads === 'function' ? heads(at) : heads.has(shape(at, []).place))");
  edit("chosen(short.blocks), limit", "cuts(start, short.blocks), limit");
  // Give equal words in different cells independent registers. Otherwise
  // every alias pattern becomes another version of the loop.
  edit("let r = isReg(x) ? seen.get(x)", "let r = isReg(x) && !(typeof heads === 'function' && x.natural) ? seen.get(x)");
  edit("const old = seen.get(x);", "const old = typeof heads === 'function' && x.open ? undefined : seen.get(x);");
  edit("function link(v: V, evidence: Evidence[] = []) {", `function link(v: V, evidence: Evidence[] = []) {
    if (blocks.length && typeof heads === "function") v = forget(v);`);
  writeFileSync(path, source + `
import { widen } from "../melt/liveness";
import { items } from "../melt/entry";
function cuts(start: V, bs: Block[]) {
  const code = stack(start).b.a.a;
  const targets = new Set(items(field(code, 1)).flatMap((s,i) =>
    s.a.n === 2n && s.b.a.n <= BigInt(i+1) ? [s.b.a.n] : []));
  const scan = bs.some(b => b.body.tag === "line" && b.body.line.tag === "scan" && b.body.line.op === 3);
  if (!targets.size || (targets.size === 1 && !scan)) return chosen(bs);
  return (v: V) => {
    const frames = stack(v);
    if (!frames.a.n) return true;
    const f = frames.b.a;
    return targets.has(field(f, 1).n) && equal(f.a, code);
  };
}

// A stale Bool can remember the last branch. An initial zero can
// distinguish the first trip. Give them fresh places in the pattern.
// The jump still passes their original values.
function forget(v: V) {
  function register(x: V) {
    const n = num(x.n);
    soft.add(n);
    return n;
  }
  return widen(v, x => {
    if (!x.open && x.a.n && x.b.a.n === 10n) {
      const payload = x.b.b.b, n = register(payload.a);
      return pair(x.a, pair(x.b.a, pair(x.b.b.a, pair(n, payload.b))));
    }
    return x;
  }, register).state;
}
`);
}
if (import.meta.main) widen(process.argv[2]);

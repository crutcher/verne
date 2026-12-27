// Enumerate method entries. A type filter only removes impossible outer
// declaration numbers. Core must select the exact method in this image.
// There is no step of its body here.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { type Code, type V, field, loadData, loadCode, pair, isPair } from "./values";
import { type Bank, run } from "./counter";
import { input } from "./check";
import { term } from "./prepare";
import { type Type, types, tag, items, vals, argumentsOf, call, text, methodId, verifyEntry } from "./entry";
import { images, encodeImages } from "./images";

const unbind = (t: V): V => t.a.n === 3n ? unbind(field(t, 2)) : t;
function signature(m: V) {
  let v = field(unbind(m.a), 2);
  const ts: V[] = [];
  for (; v.a.n === 25n; v = field(v, 2)) {
    assert.equal(v.b.a.a.n, 17n);
    ts.push(v.b.a.b.a);
  }
  assert.equal(v.a.n, 24n);
  return ts;
}

// A singleton function (including Colon), or a constructor. For open
// constructor parameters try a word instance. Never invent a closure.
function callee(t: V, decls: V[]) {
  if (t.a.n === 0n) {
    const d = decls[Number(t.b.a.n)];
    if (field(d, 8).a.n === 2n && !field(d, 4).a.n && field(t, 2).a.n === 24n)
      return tag(11, t, vals());
  }
  if (t.a.n !== 7n) return;
  function close(t: V): V {
    if (!isPair(t)) return t;
    if (t.a.n === 4n && t.b.a?.a.n === 9n) return types.Int64;
    return pair(close(t.a), close(t.b));
  }
  return close(t.b.a);
}

function candidates(decls: V[]) {
  const ancestors = (t: V) => {
    const out = new Set<bigint>([0n]);
    while (t.a.n === 0n && !out.has(t.b.a.n)) {
      out.add(t.b.a.n);
      const sup = field(decls[Number(t.b.a.n)], 3);
      if (!sup.a.n) break;
      t = sup.b;
    }
    return out;
  };
  const names = Object.keys(types) as Type[];
  const families = new Map(names.map(k => [k, ancestors(types[k])]));
  function accepts(t: V, k: Type): boolean {
    const x = unbind(t);
    switch (x.a.n) {
      case 0n: return families.get(k)!.has(x.b.a.n);
      case 1n: return accepts(x.b.a, k) || accepts(field(x, 2), k);
      case 4n: return accepts(field(x.b.a, 4), k);
      case 5n: case 6n: return accepts(x.b.a, k);
      default: return false;
    }
  }
  return (t: V) => names.filter(k => accepts(t, k));
}
function* product(ts: Type[][]): Generator<Type[]> {
  if (!ts.length) { yield []; return; }
  for (const x of ts[0]) for (const xs of product(ts.slice(1))) yield [x, ...xs];
}

export type Row = { suite: string; object: number; name: string; header: string; ts: Type[]; features: string[] };
export const excluded = /^(?:s|gcds|pairs|f|g)\(.* @ Main programs\.jl:|^(?:per_round|two_boxes|raise_word)\(.* @ Main extras\.jl:|^>\(.* @ Base operators\.jl:428$|^\*\(.* @ Base int\.jl:89$/;

export function exported(suite: string, boot: V) {
  const decls = items(field(boot, 7).a);
  const byId = new Map<number, { header: string; body: string }>();
  for (const block of readFileSync(images[suite], "utf8").split("\n\n")) {
    if (!block.includes("body = some")) continue;
    const header = block.match(/^-- (.+)\nabbrev \S+ : S.Method$/m)![1];
    const id = Number(block.match(/object = start (\d+);/)![1]);
    byId.set(id, { header, body: block.split("code = [")[1].split("lines = [")[0] });
  }
  const entries = new Map<number, { name: string; header: string; body: string; f?: V; args: V[] }>();
  for (const event of items(field(field(boot, 7), 2))) {
    if (event.a.n !== 0n) continue;
    const m = event.b.a, id = Number(field(m, 5).b.n);
    if (!field(m, 3).a.n) continue;
    const [self, ...args] = signature(m);
    assert(byId.has(id));
    entries.set(id, { name: text(field(m, 1)), ...byId.get(id)!, f: callee(self, decls), args });
  }
  assert.equal(entries.size, byId.size);
  return { entries, decls };
}

export function dispatch(root: Code, boot: V, f: V, ts: Type[], bank: Bank) {
  const { args, heap } = argumentsOf(boot, ts,
    ts.map(t => t === "Vector" ? [4n, 5n] : t === "Char" ? 65n << 24n : 1n));
  const before = call(boot, f, args, heap);
  const state = run(root, input(before), undefined, undefined, bank);
  assert(state, "dispatch exhausted Core");
  return { state, before, args };
}

export function features(body: string, ts: Type[]) {
  const fs: string[] = [];
  for (const m of body.matchAll(/\bgoto(?:ifnot .*)? (\d+),? +-- (\d+)/g))
    if (+m[1] <= +m[2]) { fs.push("loop"); break; }
  if (/\bnew \[/.test(body)) fs.push("new");
  if (/'throw'/.test(body)) fs.push("throw");
  if (ts.includes("Vector")) {
    if (/'(?:\w*setindex!|memoryrefset!)'/.test(body)) fs.push("write");
    if (/'(?:getindex|memoryrefget)'/.test(body)) fs.push("read");
  }
  if (/\bcall \[/.test(body)) fs.push("call");
  return fs;
}

function pool(dir: string) {
  const { root } = loadCode(term + "/step");
  const seen = new Set<string>(), excludedHeaders = new Set<string>();
  const rows: Row[] = [];
  // Prefer the example suites for a repeated definition. Use the
  // remaining images in the stable order in images.ts.
  for (const suite of new Set(["Programs", "Extras", ...Object.keys(images)])) {
    const boot = loadData(dir + "/" + suite);
    const { entries, decls } = exported(suite, boot);
    const options = candidates(decls), bank: Bank = new Map();
    let tries = 0;
    for (const [object, { name, header, body, f, args }] of entries) {
      if (excluded.test(header)) { excludedHeaders.add(header); continue; }
      if (!f || !args.length || seen.has(header)) continue;
      const choices = args.map(options);
      const va = unbind(args.at(-1)!).a.n;
      const arities = (va === 5n || va === 6n) && args.length > 1 ? [choices.slice(0, -1), choices] : [choices];
      let first = true;
      for (const arity of arities) {
        for (const ts of product(arity)) {
          // Keep a second witness for Char if an unconstrained slot
          // admits it. Both witnesses give just one ticket in the draw.
          if (!first && !ts.includes("Char")) continue;
          tries++;
          const { state, args } = dispatch(root, boot, f, ts, bank);
          if (methodId(state) !== object) continue;
          verifyEntry(state, args);
          seen.add(header);
          rows.push({ suite, object, name, header, ts, features: features(body, ts) });
          first = false;
          if (ts.includes("Char") || !arity.some(a => a.includes("Char"))) break;
        }
        if (!first) break;
      }
    }
    console.error(suite, entries.size, "bodies,", tries, "dispatches,", seen.size, "distinct eligible so far");
  }
  assert.equal(excludedHeaders.size, 10);
  return rows;
}

if (import.meta.main) {
  const dir = process.env.IMAGES ?? encodeImages();
  for (const row of pool(dir)) console.log(JSON.stringify(row));
}

// Exported constants, arguments, exact dispatch and samples shared by
// the interpreter census and both runs of the compiler.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { type Code, field, loadData, equal, pair, zero, nil } from "./values";
import { items, call, type Type, argumentsOf, verifyEntry, instantiate, methodId } from "./entry";
import { images, encodeImages } from "./images";
import { exported } from "./pool";
import { input } from "./check";
import { type Bank, run, markTables } from "./counter";

export const dir = process.env.VECTORS ?? process.env.EVAL_WORK + "/vectors";
export const names = Array.from({length:5}, (_, i) => "Vec" + i);
export type Pick = { suite: string; object: number; header: string; roles: string[] };
const numeric = new Set(["low","high","middle","outside","block"]);
export const typeOf = (k: string): Type => k === "V" ? "Vector" : "Int64";

// The first two calls also supply candidates for the pool. A role that
// is neither a vector nor an integer denotes an exported Julia constant.
const lengths = [8,8,6,5,4,4,3,1];
export function examples(roles: string[], i: number) {
  const n = lengths[i], high = BigInt(n);
  return roles.map((k, pos) => {
    switch (k) {
      case "V": return Array.from({length:n}, (_, j) => BigInt(
        i === 1 ? 2 : i === 2 ? n-j : i === 3 ? 1+(j+pos)%n : i === 4 ? 1 : i === 5 ? [2,1,4,3][j] : j+1));
      case "low": return 1n;
      case "high": return high;
      case "middle": return BigInt(Math.max(1, n >> 1));
      case "outside": return i < 2 ? 0n : BigInt(i % n + 1);
      case "block": return 1024n;
      default: return 0n;
    }
  });
}

export function readSuite(suite: string) {
  images[suite] = dir + "/" + suite + "Image.antt";
  const boot = loadData(process.env.VECTOR_IMAGES + "/" + suite);
  markTables(boot);
  const { entries } = exported(suite, boot);
  const constants = items(field(field(field(boot, 6).b.a.b, 1), 2));
  const calls = readFileSync(dir + "/" + suite + ".tsv","utf8").trim().split("\n").map(line => {
    const [id, args] = line.split("\t"), object = +id, roles = args.split(",");
    const { header, f, name } = entries.get(object)!;
    assert(f, header);
    const fixed = constants.splice(0, roles.length).map((x,i) =>
      numeric.has(roles[i]) || roles[i] === "V" ? undefined : x);
    return { suite, object, header, roles, fixed, f, name, boot };
  });
  assert(!constants.length);
  return calls;
}

export function sample(p: ReturnType<typeof readSuite>[number], i: number) {
  // Do not alias a growing destination with its iterator. Such a call
  // can invalidate the length assumed by an internal helper.
  const { args, heap } = argumentsOf(p.boot, p.roles.map(typeOf), examples(p.roles, i), false, 100000 + 100*i);
  p.fixed.forEach((x, j) => { if (x) args[j] = x; });
  return { args, heap };
}

export function enter(root: Code, p: ReturnType<typeof readSuite>[number], bank: Bank) {
  const { args, heap } = sample(p, 0);
  const entry = run(root, input(call(p.boot, p.f, args, heap)), undefined, undefined, bank);
  assert(entry, "Core dispatch fuel");
  if (methodId(entry) !== p.object) return;
  verifyEntry(entry, args);
  const state = pair(p.boot.a, entry.b);
  assert(equal(entry, instantiate(state,args,heap,nil,zero)));
  return { state, name: p.name, ts: p.roles.map(typeOf), fn: p.f, fixed: p.fixed };
}

if (import.meta.main) {
  for (const n of names) images[n] = dir + "/" + n + "Image.antt";
  console.log(encodeImages(process.argv.slice(2).length ? process.argv.slice(2) : names, true));
}

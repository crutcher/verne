// Written.written_ref prefixes one tag per maker, then emits the
// starting number and each successive allocation number. The code
// is injective. For equality of two such lists compare the keys.
import { type V, zero, one, nil, cons } from "./values";

export function written(r: V): V {
  let tail = nil, depth = 0;
  while (r.a.n === 1n) {
    tail = cons(r.b.b,tail);
    r = r.b.a;
    depth++;
  }
  tail = cons(zero,cons(r.b,tail));
  while (depth--) tail = cons(one,tail);
  return tail;
}

// A single running task, start 0. The current number belongs to no
// object yet. Verbs.with_new increments it on every allocation.
import { type V, pair, field, zero, one, equal } from "./values";

const me = pair(zero,zero);
export function nextKey(s: V) {
  return pair(one,pair(me,field(s,1).b.a.b.a));
}

export function fresh(s: V) {
  const makers = field(s,1);
  if (!makers.a.n || !equal(makers.b.a.a,me)) return false;
  const made = makers.b.a.b.a.n;
  if (typeof made !== "bigint") return false;
  for (let xs = s.a; xs.a.n; xs = xs.b.b) {
    const key = xs.b.a.a;
    if (key.a.n === 1n && equal(key.b.a,me) && key.b.b.n >= made) return false;
  }
  return true;
}

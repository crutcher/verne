/**
 * types's difftest generators and operations (#1986; ported from `tools/python/difftest_gens/types.py`):
 * programs of type constructions for the `types` driver, each a `Program` (its bytes, written byte by
 * byte so that a leading zero stays, #1657), then `GENERATORS` and `CRATE`, one entry a line.
 *
 * Each function is its Python namesake's draw for draw (`common.ts` says how). Where Python evaluates a
 * conditional expression, its condition draws first, then the branch taken; a list literal's entries
 * draw before the index into it; `and` draws only when what is left of it holds. The comments mark the
 * places where that order is easy to get wrong.
 */
import { cratePath } from "../crate_dirs.ts";
import { type Choices, Program, type ProgramGenerator } from "./common.ts";
import type { Crate } from "./index.ts";

/** A draw from 0 to `top`, as a number: every bound here is small. */
const d = (c: Choices, top: number): number => Number(c.draw(top));

/** `list[i]` as Python indexes: a negative `i` counts from the end, and one out of range throws (`IndexError`). */
function ix<T>(list: readonly T[], i: number): T {
  const j = i < 0 ? list.length + i : i;
  if (j < 0 || j >= list.length) throw new Error(`IndexError: list index ${i} out of range`);
  return list[j] as T;
}

/** `list.pop(i)` as Python pops: a negative `i` counts from the end, and one out of range throws. */
function pop<T>(list: T[], i: number): T {
  const j = i < 0 ? list.length + i : i;
  if (j < 0 || j >= list.length) throw new Error(`IndexError: pop index ${i} out of range`);
  return list.splice(j, 1)[0] as T;
}

/** `0..n-1`, empty when `n` isn't positive: Python's `range(n)`. */
const range = (n: number): number[] => Array.from({ length: Math.max(0, n) }, (_, i) => i);

/** Python's `a // b`: rounded toward minus infinity (a replayed stream can make `a` negative). */
const floorDiv = (a: number, b: number): number => Math.floor(a / b);

// The `types` oracle's leaves (tools/julia/difftest/types.jl's `LEAVES`), by their bytes, and its
// constructions: a union, tuple or `Vararg` tuple of the last n types (the base plus n), `Type{t}` and
// `Core.TypeEgal{t}` of the last one.
export const INT64 = 0;
export const INT8 = 1;
export const FLOAT64 = 2;
export const BOOL = 3;
export const NOTHING = 4;
export const REAL = 5;
export const INTEGER = 6;
export const SIGNED = 7;
export const ANY = 8;
export const BOTTOM = 9;
export const NUMBER = 10;
export const DATATYPE = 11;
export const UNION_T = 12;
export const UNIONALL = 13;
export const TYPEEQ = 14;
export const TYPEOFBOTTOM = 15;
export const UNION_OF = 16;
export const TUPLE_OF = 32;
export const VARARG_OF = 48;
export const TYPE_OF = 64;
export const EGAL_OF = 65;
export const UNITRANGE = 66;
export const BINDER = 80;
export const ABSTRACTVECTOR = 96;
export const SEP = 255;

/**
 * A program of type constructions for the `types` driver (#561): leaves (builtins, `Any`, `Union{}`, the
 * kinds; with `ranges`, also `UnitRange{Int64}`, `Base`'s, which a union orders first, #1377), `Type{t}`,
 * `Core.TypeEgal{t}` (#655), unions of up to 4, tuples of up to 4, and `Vararg` tuples; mostly leaves
 * early on.
 */
export function genTypeProgram(c: Choices, ranges = false): Program {
  const out: number[] = [];
  for (const i of range(1 + d(c, 9))) {
    const k = d(c, 11);
    // `ranges and c.draw(7) == 0` draws only with `ranges`.
    if (k < 5 || i < 2) out.push(ranges && d(c, 7) === 0 ? UNITRANGE : d(c, TYPEOFBOTTOM));
    else if (k === 10) out.push(TYPE_OF);
    else if (k === 11) out.push(EGAL_OF);
    else if (k < 7) out.push(UNION_OF + 1 + d(c, 3));
    else if (k < 9) out.push(TUPLE_OF + d(c, 4));
    else out.push(VARARG_OF + d(c, 3));
  }
  // End on a construction or two, so that the result is mostly a union or a tuple.
  for (const _ of range(1 + d(c, 1))) out.push(ix([UNION_OF + 2, UNION_OF + 3, TUPLE_OF + 2, VARARG_OF + 1], d(c, 3)));
  return new Program(out);
}

/**
 * A `subenv` case (#1230): one or two binders with bound codes (mostly none, else `<:Integer` or
 * `>:Integer`), a closed left side (mostly a tuple of concrete leaves, `UnitRange{Int64}` among them, now
 * and then `Type{}` of one), and an open body shaped like it: each element a binder, `Type{binder}`,
 * `Union{binder, leaf}` (#1240), `AbstractVector{binder}`, the left side's own leaf or another, any of
 * them sometimes in a union with a leaf (#1231) or the other binder (#1485), sometimes with a `Vararg`
 * binder tail or an element more or fewer. The left side can be a union of two tuples (#1231). Each binder
 * appears in the body, though in a union Julia may leave it undetermined (`open`).
 */
export function genSubenvProgram(c: Choices): Program {
  const n = 1 + d(c, 1);
  let out = [n];
  for (const _ of range(n)) out.push(ix([0, 0, 0, 1, 2], d(c, 4)));
  const left = [INT64, INT8, FLOAT64, BOOL, NOTHING, UNITRANGE, INTEGER, REAL, ANY];
  const leftLeaf = () => ix(left, d(c, left.length - 1));
  let binder = () => BINDER + d(c, n - 1);
  if (d(c, 5) === 0) {
    // A bare body has one binder.
    out = [1, ix(out, 1)];
    binder = () => BINDER;
    out.push(leftLeaf(), SEP);
    out.push(...(d(c, 1) ? [binder()] : [binder(), ABSTRACTVECTOR]));
    return new Program(out);
  }
  const m = 1 + d(c, 2);
  // `left[c.draw(5) if c.draw(3) else c.draw(len(left) - 1)]`: the condition draws first.
  const drawLeft = () => ix(left, d(c, 3) ? d(c, 5) : d(c, left.length - 1));
  const xs = range(m).map(drawLeft);
  // Now and then a left element is `Type{x}`, for a body's `Type{binder}` (#1240).
  const types = range(m).map(() => d(c, 5) === 0);
  xs.forEach((x, i) => out.push(...(types[i] ? [x, TYPE_OF] : [x])));
  out.push(TUPLE_OF + m);
  // Sometimes a union of two tuples on the left (#1231 layer 2): the search matches each.
  if (d(c, 5) === 0) {
    const ys = range(m).map(drawLeft);
    out.push(...ys, TUPLE_OF + m, UNION_OF + 2);
  }
  out.push(SEP);
  const om = Math.max(n, Math.min(3, m + ix([0, 0, 0, 0, 1, -1], d(c, 5))));
  const body: number[] = [];
  for (const i of range(om)) {
    // Each binder occurs in its own element, though a union can leave it undetermined.
    const k = i < n ? d(c, 2) : d(c, 5);
    const b = i < n ? BINDER + i : binder();
    let el: number[] = [];
    if (k < 2) {
      // Sometimes the binder sits in `Type{}` or a union with a leaf (#1240).
      const shape = d(c, 7);
      if (shape === 0 || (i < m && ix(types, i) && shape < 4)) el = [b, TYPE_OF];
      else if (shape === 1) el = [b, leftLeaf(), UNION_OF + 2];
      else el = [b];
    } else if (k === 2) el = [b, ABSTRACTVECTOR];
    else if (k === 3 && i < m) el = [ix(xs, i)];
    else el = [leftLeaf()];
    // Sometimes any element is in a union with a leaf, either way round (#1231): the search chooses a
    // member. The leaf draws before the side.
    const wrap = d(c, 7);
    if (wrap === 0) {
      const other = [leftLeaf()];
      el = [...(d(c, 1) ? [...el, ...other] : [...other, ...el]), UNION_OF + 2];
    } else if (n === 2 && k <= 2 && wrap <= 2) {
      // Union{S,T}, Union{leaf,S,T} and Union{AbstractVector{S},T} (#1485).
      // Put a closed leaf before the binders as Julia does.
      const other = b === BINDER ? BINDER + 1 : BINDER;
      if (el[2] === UNION_OF + 2) el = [ix(el, 1), b, other, UNION_OF + 3];
      else if (k === 2 && wrap === 2) el = [other, ABSTRACTVECTOR, b, UNION_OF + 2];
      else el = [...el, other, UNION_OF + 2];
    }
    body.push(...el);
  }
  if (d(c, 4) === 0) {
    body.push(binder());
    body.push(VARARG_OF + om);
  } else body.push(TUPLE_OF + om);
  return new Program([...out, ...body]);
}

// Leaves for `subopen`, and the supertypes a right side may widen each to.
const SUBOPEN_LEAVES = [INT64, INTEGER, BOOL, FLOAT64];
const SUBOPEN_UP: Record<number, number[]> = {
  [INT64]: [INT64, INTEGER, REAL, ANY],
  [INTEGER]: [INTEGER, REAL, ANY],
  [BOOL]: [BOOL, INTEGER, ANY],
  [FLOAT64]: [FLOAT64, REAL, ANY],
};

/** A `subopen` side's element as a shape: its kind, its binder (or none), and its leaf. */
type OpenEl = [kind: "b" | "l" | "u" | "vb" | "vl", b: number | null, x: number];

/**
 * A `subopen` side's element as a shape: a binder (`"b"`), a leaf (`"l"`), a union of a binder and a leaf
 * (`"u"`), or `AbstractVector{}` of a binder (`"vb"`) or a leaf (`"vl"`). The first `n` elements mention
 * each of the `n` binders.
 */
function subopenElement(c: Choices, n: number, i: number): OpenEl {
  const b = i < n ? i : n ? d(c, n - 1) : null;
  const x = ix(SUBOPEN_LEAVES, d(c, SUBOPEN_LEAVES.length - 1));
  const k = b !== null ? d(c, 5) : 1 + d(c, 1) * 3;
  if (b !== null) return ix<OpenEl>([["b", b, x], ["b", b, x], ["l", b, x], ["u", b, x], ["vb", b, x], ["vl", b, x]], k);
  return ix<OpenEl>([["l", b, x], ["vl", b, x]], floorDiv(k, 4));
}

function subopenBytes([k, b, x]: OpenEl): number[] {
  const v = BINDER + (b ?? 0);
  return { b: [v], l: [x], u: [v, x, UNION_OF + 2], vb: [v, ABSTRACTVECTOR], vl: [x, ABSTRACTVECTOR] }[k];
}

/**
 * A right element over a left one, mostly one that holds it: a leaf widened, a binder as one of the
 * right's binders or `Any`, an invariant part as it is or over a right binder; now and then any.
 */
function subopenWiden(c: Choices, [k, , x]: OpenEl, nb: number): OpenEl {
  const rb = nb ? d(c, nb - 1) : null;
  if (d(c, 5) === 0) return subopenElement(c, nb, nb);
  if (k === "l") {
    const up = SUBOPEN_UP[x] as number[];
    // `(…) if rb is None or c.draw(2) else (…)`: the draw only with a binder.
    return rb === null || d(c, 2) ? ["l", null, ix(up, d(c, up.length - 1))] : ["b", rb, x];
  }
  if (k === "b" || k === "u") {
    if (rb !== null && d(c, 2)) return k === "b" || d(c, 1) ? ["b", rb, x] : ["u", rb, x];
    return ["l", null, ANY];
  }
  if (k === "vl") return rb === null || d(c, 1) ? ["vl", null, x] : ["vb", rb, x];
  return rb !== null ? ["vb", rb, x] : ["vl", null, INT64];
}

/**
 * A `subopen` case (#1385): a left side with 1 or 2 ∀ binders (bound codes none, `<:Integer`,
 * `>:Integer`, `Int64<:T<:Int64`), 255, and a right side with 0 to 2 binders. Each side is a tuple of 1 to
 * 3 elements, or now and then a bare `AbstractVector{}`; the right side's elements mostly widen the left's
 * (`subopenWiden`), so that `a <: b` holds about as often as not.
 */
export function genSubopenProgram(c: Choices): Program {
  const na = 1 + d(c, 1);
  const nb = d(c, 2);
  const m = Math.max(na, 1 + d(c, 2));
  const codes = (n: number) => range(n).map(() => ix([0, 0, 1, 2, 3], d(c, 4)));
  const left = range(m).map((i) => subopenElement(c, na, i));
  let right = left.map((el) => subopenWiden(c, el, nb));
  // The right side mentions each of its binders.
  for (const i of range(nb)) if (!right.some((r) => r[1] === i && (r[0] === "b" || r[0] === "u" || r[0] === "vb"))) right.push(["b", i, INT64]);
  if (right.length > 4) right = right.slice(0, 4);
  const out = [na, ...codes(na)];
  if (d(c, 7) === 0) out.push(BINDER, ABSTRACTVECTOR);
  else out.push(...left.flatMap(subopenBytes), TUPLE_OF + m);
  out.push(SEP, nb, ...range(nb).map(() => ix([0, 0, 0, 0, 1, 3], d(c, 5))));
  out.push(...right.flatMap(subopenBytes), TUPLE_OF + right.length);
  return new Program(out);
}

// `gnorm`'s `where Tk` step (111 + k), and its leaves: concrete, abstract, `Any`, now and then `Union{}`.
const WHERE_OF = 112;
const GNORM_LEAVES = [INT64, INT8, INTEGER, REAL, ANY, BOOL, SIGNED, UNITRANGE];

/**
 * A `gnorm` term over the variables in `scope`, as program bytes that push one type. `fresh` is the list
 * of variables made so far: a `where` makes the next (up to 3), and its body mentions it.
 */
function gnormTerm(c: Choices, scope: number[], fresh: number[], depth: number): number[] {
  const k = depth < 3 ? d(c, 11) : d(c, 3);
  if (k < 3 && scope.length) return [BINDER + ix(scope, d(c, scope.length - 1))];
  // `GNORM_LEAVES[…] if c.draw(15) else BOTTOM`: the condition draws first.
  if (k < 4 || (k < 3 && !scope.length)) return [d(c, 15) ? ix(GNORM_LEAVES, d(c, GNORM_LEAVES.length - 1)) : BOTTOM];
  if (k < 6 && fresh.length < 3) {
    const v = fresh.length;
    fresh.push(v);
    const inner = [...scope, v];
    // The body mentions its variable: as an element beside others, or alone under a constructor.
    const m = d(c, 2);
    const shape = d(c, 4);
    let parts = [[BINDER + v], ...range(m).map(() => gnormTerm(c, inner, fresh, depth + 1))];
    if (d(c, 1)) parts = parts.reverse();
    let body: number[];
    if (shape === 0 && m) body = [...parts.flat(), UNION_OF + m + 1];
    else if (shape === 1 && m) body = [...parts.flat(), VARARG_OF + m];
    else if (shape === 2) body = [...(parts[0] as number[]), ix([ABSTRACTVECTOR, TYPE_OF], d(c, 1))];
    else body = [...parts.flat(), TUPLE_OF + m + 1];
    return [...body, WHERE_OF + v];
  }
  if (k === 6) return [...gnormTerm(c, scope, fresh, depth + 1), TYPE_OF];
  if (k === 7) return [...gnormTerm(c, scope, fresh, depth + 1), ABSTRACTVECTOR];
  if (k === 8) return [...gnormTerm(c, scope, fresh, depth + 1), ...gnormTerm(c, scope, fresh, depth + 1), UNION_OF + 2];
  const m = d(c, 2);
  return [...range(m + 1).flatMap(() => gnormTerm(c, scope, fresh, depth + 1)), k === 11 ? VARARG_OF + m : TUPLE_OF + m + 1];
}

/**
 * A `gnorm` case (#1370): up to 3 variables `T1`… with bound codes (none, `<:Integer`, `>:Integer`,
 * `Int64<:T<:Int64`, `<:Int64`, `<:Union{}`, `<:` the one before), each made by a `where` around a body
 * that mentions it (`gnormTerm`), and the whole applied, mostly as a tuple's element, so that Julia
 * normalizes it (#1228): `Tuple{p}`, `Tuple{p, leaf}`, `Tuple{Vararg{p}}`, `AbstractVector{p}`,
 * `Union{p, leaf}`, `Type{p}`, or `p` itself.
 */
export function genGnormProgram(c: Choices): Program {
  const fresh: number[] = [];
  const t = d(c, 8);
  let body = gnormTerm(c, [], fresh, 0);
  if (!fresh.length) {
    fresh.push(0);
    body = [...body, BINDER, TUPLE_OF + 2, WHERE_OF];
  }
  const leaf = ix(GNORM_LEAVES, d(c, GNORM_LEAVES.length - 1));
  const top = ix([[TUPLE_OF + 1], [TUPLE_OF + 1], [TUPLE_OF + 1], [leaf, TUPLE_OF + 2], [VARARG_OF], [ABSTRACTVECTOR], [leaf, UNION_OF + 2], [TYPE_OF], []], t);
  const codes = fresh.map(() => ix([0, 0, 1, 2, 3, 4, 4, 5, 6, 6], d(c, 9)));
  return new Program([fresh.length, ...codes, ...body, ...top]);
}

// Inner binders in an open program (#1518): open one with a bound code, the innermost open one, close it.
const INNER_OPEN = 112;
const INNER_VAR = 79;
const INNER_CLOSE = 127;

type InnerKind = "b" | "l" | "vl" | "iv" | "ivv" | "it" | "iu" | "sv" | "svv" | "st" | "vvl" | "tl";
/** A `subinner` element as a shape: its kind, its binder (or none), its leaf and its inner bound code. */
type InnerEl = [kind: InnerKind, b: number | null, x: number, code: number];

const INNER_SHAPES: InnerKind[] = ["iv", "iv", "ivv", "ivv", "it", "iu", "l", "vl", "b", "iv"];

/**
 * A `subinner` left element as a shape: an inner ∀ (`"i"`, mostly `Int64<:U<:Int64`, code 3) under
 * `AbstractVector{}` (`"iv"`), under two (`"ivv"`), in a tuple (`"it"`) or bare (`"iu"`); else a leaf
 * (`"l"`), `AbstractVector{}` of one (`"vl"`), or one of the `n` outer binders (`"b"`), which need not be
 * mentioned.
 */
function subinnerLeft(c: Choices, n: number): InnerEl {
  const x = ix(SUBOPEN_LEAVES, d(c, SUBOPEN_LEAVES.length - 1));
  const code = ix([3, 3, 3, 0, 1, 2], d(c, 5));
  const shape = ix(INNER_SHAPES, d(c, INNER_SHAPES.length - 1));
  return [shape, d(c, n - 1), x, code];
}

function subinnerBytes([k, b, x, code]: InnerEl): number[] {
  const i = [INNER_OPEN + code];
  const v = BINDER + (b ?? 0);
  const table: Record<InnerKind, number[]> = {
    b: [v],
    l: [x],
    vl: [x, ABSTRACTVECTOR],
    iv: [...i, INNER_VAR, ABSTRACTVECTOR, INNER_CLOSE],
    ivv: [...i, INNER_VAR, ABSTRACTVECTOR, INNER_CLOSE, ABSTRACTVECTOR],
    it: [...i, INNER_VAR, TUPLE_OF + 1, INNER_CLOSE],
    iu: [...i, INNER_VAR, INNER_CLOSE],
    sv: [v, ABSTRACTVECTOR],
    svv: [v, ABSTRACTVECTOR, ABSTRACTVECTOR],
    st: [v, TUPLE_OF + 1],
    vvl: [x, ABSTRACTVECTOR, ABSTRACTVECTOR],
    tl: [x, TUPLE_OF + 1],
  };
  return table[k];
}

/**
 * A right element over a left one: mostly the same shape with right binder `rb` where the inner ∀ was (an
 * ∃ binder outside an inner ∀, Julia's `depth0`), or, with `rb` none, `Int64` or another leaf there; now
 * and then `Any` or an inner ∀ on the right too.
 */
function subinnerRight(c: Choices, [k, , x]: InnerEl, rb: number | null): InnerEl {
  // The list's own draw comes before the index into it.
  const other = ix(SUBOPEN_LEAVES, d(c, SUBOPEN_LEAVES.length - 1));
  const y = ix([INT64, INT64, x, other], d(c, 3));
  if (rb === null && d(c, 9) === 0) return ["l", null, ANY, 0];
  if (rb === null && d(c, 9) === 0) return ["iv", null, x, ix([0, 3], d(c, 1))];
  if (k === "iv" || k === "vl") return rb !== null ? ["sv", rb, x, 0] : ["vl", null, y, 0];
  if (k === "ivv") return rb !== null ? ["svv", rb, x, 0] : ["vvl", null, y, 0];
  if (k === "it") return rb !== null ? ["st", rb, x, 0] : ["tl", null, ix([y, INTEGER, ANY], d(c, 2)), 0];
  if (k === "iu" || k === "l") return rb !== null ? ["b", rb, x, 0] : ["l", null, ix([y, INTEGER, REAL, ANY], d(c, 3)), 0];
  return rb !== null ? ["b", rb, x, 0] : ["l", null, ANY, 0];
}

/**
 * A `subinner` case (#1518, the `subopen` op on other programs): a left side with 1 or 2 outer binders (a
 * program can't start with a zero byte) whose tuple of 1 to 3 elements holds inner ∀s (`subinnerLeft`),
 * mostly with bounds that are one type, under `AbstractVector{}` (invariant) or in a tuple (covariant);
 * and a right side shaped like it (`subinnerRight`), each element over a binder of its own (up to 2) or
 * none, so that the ∃ binders sit outside the inner ∀s, where Julia's `depth0` rule decides, and `a <: b`
 * holds about as often as not.
 */
export function genSubinnerProgram(c: Choices): Program {
  const na = 1 + d(c, 1);
  const m = 1 + d(c, 2);
  const left = range(m).map(() => subinnerLeft(c, na));
  const right: InnerEl[] = [];
  let nb = 0;
  for (const el of left) {
    let rb: number | null = null;
    if (nb < 2 && d(c, 2) > 0) {
      // A binder already used, now and then, for a diagonal or a shared ∃ binder.
      rb = nb && d(c, 3) === 0 ? d(c, nb - 1) : nb;
      nb = Math.max(nb, rb + 1);
    }
    right.push(subinnerRight(c, el, rb));
  }
  const out = [na, ...range(na).map(() => ix([0, 0, 1, 3], d(c, 3)))];
  let rest: number[];
  if (m === 1 && d(c, 3) === 0) {
    out.push(...subinnerBytes(ix(left, 0)));
    rest = subinnerBytes(ix(right, 0));
  } else {
    out.push(...left.flatMap(subinnerBytes), TUPLE_OF + m);
    rest = [...right.flatMap(subinnerBytes), TUPLE_OF + m];
  }
  out.push(SEP, nb, ...range(nb).map(() => ix([0, 0, 0, 1, 3], d(c, 4))), ...rest);
  return new Program(out);
}

// Bound codes for a binder whose upper bound is a union of arms (#1518), and the arms.
const ARM_CODES: Record<number, number[]> = { 4: [INT64, FLOAT64], 5: [DATATYPE, UNIONALL], 6: [INT64, BOOL, FLOAT64] };

/**
 * A `subarm` case (#1518, the `subopen` op on other programs), aimed at Julia's ∀ arm split: a left binder
 * `T1` whose upper bound is a union of arms (mostly `Union{Int64,Float64}`, now and then the kinds, which
 * mustn't split, or three arms), sometimes a second binder; a body of 1 to 3 elements, mostly `T1` twice
 * or more (diagonal), else a leaf or `AbstractVector{T1}` (invariant); and a right side: the union of the
 * body with each arm for `T1`, mostly in full, sometimes with an arm dropped or mixed
 * (`Tuple{Int64,Float64}`), or a tuple of the arms' union, `Tuple{S,S} where S`, or `Real`s.
 */
export function genSubarmProgram(c: Choices): Program {
  const code = ix([4, 4, 4, 6, 5], d(c, 4));
  const arms = ARM_CODES[code] as number[];
  const na = 1 + (d(c, 3) === 0 ? 1 : 0);
  const m = 1 + d(c, 2);
  let kinds = range(m).map(() => ix(["t", "t", "t", "t", "l", "v"], d(c, 5)));
  // `c.draw(4) > 0 and kinds.count("t") < 2`: the draw comes first. `kinds[:2] = …` replaces up to two.
  if (d(c, 4) > 0 && kinds.filter((k) => k === "t").length < 2) kinds = [...(m > 1 ? ["t", "t"] : ["t"]), ...kinds.slice(2)];
  const leaf = ix([INT64, INTEGER, NOTHING], d(c, 2));
  const wrap = m > 1 || d(c, 1) === 1;

  const body = (x: number, alt: number | null = null): number[] => {
    const out: number[] = [];
    let seen = 0;
    for (const k of kinds) {
      if (k === "t") {
        seen += 1;
        out.push(alt !== null && seen === 2 ? alt : x);
      } else if (k === "l") out.push(leaf);
      else out.push(x, ABSTRACTVECTOR);
    }
    return [...out, ...(wrap ? [TUPLE_OF + m] : [])];
  };

  const left = body(BINDER);
  const out = [na, code, ...(na === 2 ? [ix([0, 4], d(c, 1))] : []), ...left];
  let nb = 0;
  let codes: number[] = [];
  let rest: number[];
  const r = d(c, 9);
  if (r < 6) {
    const picks = [...arms];
    if (d(c, 1)) picks.reverse();
    if (r === 4 && picks.length > 1) pop(picks, d(c, picks.length - 1));
    rest = picks.flatMap((a) => body(a, r === 5 && a !== arms[0] ? (arms[0] as number) : null));
    if (picks.length > 1) rest.push(UNION_OF + picks.length);
  } else if (r === 6) {
    const u = [...arms, UNION_OF + arms.length];
    rest = kinds.flatMap((k) => (k === "t" ? u : k === "l" ? [leaf] : [...u, ABSTRACTVECTOR]));
    if (wrap) rest.push(TUPLE_OF + m);
  } else if (r === 7) {
    nb = 1;
    codes = [0];
    rest = body(BINDER);
  } else rest = body(ix([REAL, ANY], d(c, 1)));
  out.push(SEP, nb, ...codes, ...rest);
  return new Program(out);
}

// Leaves for specificity, most telling first: the numeric tower, `Any`, then the kinds and the rest.
const MS_LEAVES = [INT64, INTEGER, REAL, ANY, SIGNED, FLOAT64, INT8, DATATYPE, UNION_T, TYPEOFBOTTOM, TYPEEQ, UNIONALL, BOOL, NOTHING, NUMBER, BOTTOM];

/** A type for `ms` as a tree (Python's tuples `("leaf", x)`, `("type", t)`, `("union", xs)`, `("va", xs, rest)`…). */
export type Tree =
  | { k: "leaf"; x: number }
  | { k: "type"; t: Tree }
  | { k: "egal"; t: Tree }
  | { k: "union"; xs: Tree[] }
  | { k: "tuple"; xs: Tree[] }
  | { k: "va"; xs: Tree[]; rest: Tree };

const leafT = (x: number): Tree => ({ k: "leaf", x });

/** Whether two trees are equal, as Python's `==` on their tuples. */
export function treeEq(a: Tree, b: Tree): boolean {
  if (a.k !== b.k) return false;
  if (a.k === "leaf") return a.x === (b as typeof a).x;
  if (a.k === "type" || a.k === "egal") return treeEq(a.t, (b as typeof a).t);
  const bs = (b as typeof a).xs;
  if (a.xs.length !== bs.length || !a.xs.every((x, i) => treeEq(x, bs[i] as Tree))) return false;
  return a.k !== "va" || treeEq(a.rest, (b as typeof a).rest);
}

/**
 * A type for `ms` as a tree: a leaf, `Type{t}`, a union of 2 to 4 (the most the drivers' union op takes),
 * a tuple of up to 3, a `Vararg` tuple of up to 2 fixed elements and its rest, or, with `egal`,
 * `Core.TypeEgal{t}` (#655).
 */
export function msTree(c: Choices, depth: number, egal = false): Tree {
  const k = depth > 0 ? d(c, egal ? 8 : 7) : 0;
  if (k <= 2) return leafT(ix(MS_LEAVES, d(c, MS_LEAVES.length - 1)));
  if (k === 3) return { k: "type", t: msTree(c, depth - 1, egal) };
  if (k === 4) return { k: "union", xs: range(2 + d(c, 2)).map(() => msTree(c, depth - 1, egal)) };
  if (k === 5) return { k: "tuple", xs: range(d(c, 3)).map(() => msTree(c, depth - 1, egal)) };
  if (k === 8) return { k: "egal", t: msTree(c, depth - 1, egal) };
  const xs = range(d(c, 2)).map(() => msTree(c, depth - 1, egal));
  return { k: "va", xs, rest: msTree(c, depth - 1, egal) };
}

/**
 * A type near `t`: a leaf swapped, a union or tuple member added or dropped, a `Vararg` added or dropped,
 * or the same done one level down.
 */
export function msMutate(c: Choices, t: Tree): Tree {
  if (t.k === "leaf") return leafT(ix(MS_LEAVES, d(c, MS_LEAVES.length - 1)));
  if (t.k === "type" || t.k === "egal") return d(c, 1) === 0 ? ({ k: t.k, t: msMutate(c, t.t) } as Tree) : msTree(c, 1);
  const xs = [...t.xs];
  const k = d(c, 3);
  if (k === 0 && xs.length) {
    const i = d(c, xs.length - 1);
    const j = i < 0 ? xs.length + i : i;
    xs[j] = msMutate(c, ix(xs, i));
  } else if (k === 1) xs.push(msTree(c, 1));
  else if (k === 2 && xs.length > (t.k === "union" ? 2 : 0)) pop(xs, d(c, xs.length - 1));
  if (t.k === "union") return { k: "union", xs };
  if (t.k === "tuple") return k === 3 ? { k: "va", xs, rest: msTree(c, 1) } : { k: "tuple", xs };
  return k === 3 ? { k: "tuple", xs } : { k: "va", xs, rest: k === 0 && !t.xs.length ? msMutate(c, t.rest) : t.rest };
}

export function msEmit(t: Tree, out: number[]): void {
  if (t.k === "leaf") out.push(t.x);
  else if (t.k === "type") {
    msEmit(t.t, out);
    out.push(TYPE_OF);
  } else if (t.k === "egal") {
    msEmit(t.t, out);
    out.push(EGAL_OF);
  } else if (t.k === "union" || t.k === "tuple") {
    for (const x of t.xs) msEmit(x, out);
    out.push((t.k === "union" ? UNION_OF : TUPLE_OF) + t.xs.length);
  } else {
    for (const x of t.xs) msEmit(x, out);
    msEmit(t.rest, out);
    out.push(VARARG_OF + t.xs.length);
  }
}

/** Two types for `ms` (#638), the second most often a mutation of the first, so that both are often ordered: `Any` first, then the two. */
export function genMsProgram(c: Choices): Program {
  const a = msTree(c, 3, true);
  const b = d(c, 2) > 0 ? msMutate(c, a) : msTree(c, 3, true);
  const out = [ANY];
  msEmit(a, out);
  msEmit(b, out);
  return new Program(out);
}

// Concrete argument types for a call: `Int64`, `Int8`, `Float64`, `Bool`, `Nothing`. What each leaf
// admits of them.
const CALL_LEAVES = [INT64, INT8, FLOAT64, BOOL, NOTHING];
const ADMITS: Map<number, number[]> = new Map([
  [INT64, [INT64]],
  [INT8, [INT8]],
  [FLOAT64, [FLOAT64]],
  [BOOL, [BOOL]],
  [NOTHING, [NOTHING]],
  [REAL, [INT64, INT8, FLOAT64, BOOL]],
  [INTEGER, [INT64, INT8, BOOL]],
  [SIGNED, [INT64, INT8]],
  [ANY, [INT64, INT8, FLOAT64, BOOL, NOTHING]],
  [NUMBER, [INT64, INT8, FLOAT64, BOOL]],
]);
// Types passed as values (#655): the argument's type is `Core.TypeEgal{T}` (the driver's op 65), which
// `Type{T}`, `DataType` (for these, all datatypes), `Any` and `Type` admit.
const TYPE_ARGS = [INT64, INT8, FLOAT64, BOOL, NOTHING, INTEGER, ANY, DATATYPE];

/** A type value's argument type: a leaf, then `Core.TypeEgal{…}` of it. */
const typeArg = (c: Choices): number[] => [ix(TYPE_ARGS, d(c, TYPE_ARGS.length - 1)), EGAL_OF];

/**
 * An argument type, as bytes, that `t` admits when one can be read off it (a concrete type, or a type
 * value for `Type{T}`, `DataType` and now and then `Any`); else any.
 */
function callElem(c: Choices, t: Tree): number[] {
  if (t.k === "leaf" && t.x === DATATYPE) return typeArg(c);
  if (t.k === "leaf" && ADMITS.has(t.x)) {
    if (t.x === ANY && d(c, 3) === 0) return typeArg(c);
    const xs = ADMITS.get(t.x) as number[];
    return [ix(xs, d(c, xs.length - 1))];
  }
  if (t.k === "type" && t.t.k === "leaf" && TYPE_ARGS.includes(t.t.x)) return [t.t.x, EGAL_OF];
  if (t.k === "union") return callElem(c, ix(t.xs, d(c, t.xs.length - 1)));
  return d(c, 4) === 0 ? typeArg(c) : [ix(CALL_LEAVES, d(c, CALL_LEAVES.length - 1))];
}

/** `t` with each `Union{}` leaf made `Any`, so that no tuple in it holds `Union{}`. */
function noBottom(t: Tree): Tree {
  if (t.k === "leaf") return t.x === BOTTOM ? leafT(ANY) : t;
  if (t.k === "type" || t.k === "egal") return t;
  if (t.k === "va") return { k: "va", xs: t.xs.map(noBottom), rest: noBottom(t.rest) };
  return { k: t.k, xs: t.xs.map(noBottom) } as Tree;
}

/** A signature's element: as `msTree`, but never holding `Union{}` where a tuple can't. */
const sigElem = (c: Choices, depth: number): Tree => noBottom(msTree(c, depth));

/** A method's signature: a tuple of up to 3 elements, or up to 2 and a `Vararg`. */
function sigTree(c: Choices): Tree {
  if (d(c, 2) < 2) return { k: "tuple", xs: range(d(c, 3)).map(() => sigElem(c, 1)) };
  const xs = range(d(c, 2)).map(() => sigElem(c, 1));
  return { k: "va", xs, rest: sigElem(c, 1) };
}

/** A signature's elements: a tuple's, or a `Vararg` tuple's fixed ones (Python's `s[1]`). */
const elems = (t: Tree): Tree[] => (t.k === "union" || t.k === "tuple" || t.k === "va" ? t.xs : []);

/**
 * A table of 1 to 4 signatures, later ones often a mutation of an earlier one (or the same, a
 * redefinition), and a call (#640). The call's arguments are, most often, read off a signature, so that
 * it applies: an element's admitted concrete type, or a type value (`Core.TypeEgal{T}`, #655) for
 * `Type{T}`, `DataType` and now and then `Any`, and up to 2 more for a `Vararg`.
 */
export function genDispatchProgram(c: Choices): Program {
  let n = 1 + d(c, 3);
  let sigs: Tree[] = [];
  if (d(c, 3) === 0) {
    // `(x, y)` and `(y, x)` from the numeric tower, called with `Int64`s and `Int8`s, which both admit:
    // ambiguous, unless one pair is more specific.
    const tower = [0, 7, 6, 5, 10, 8];
    const x = ix(tower, d(c, 5));
    const y = ix(tower, d(c, 5));
    sigs = [
      { k: "tuple", xs: [leafT(x), leafT(y)] },
      { k: "tuple", xs: [leafT(y), leafT(x)] },
    ];
    n = Math.max(n, 2);
  }
  for (const _ of range(n - sigs.length)) {
    const k = d(c, 4);
    let s: Tree;
    const last = sigs[sigs.length - 1];
    // `ms_mutate(c, sigs[…]) if c.draw(2) > 0 else sigs[…]`: the condition draws first.
    if (sigs.length && k === 0) s = d(c, 2) > 0 ? msMutate(c, ix(sigs, d(c, sigs.length - 1))) : ix(sigs, d(c, sigs.length - 1));
    else if (sigs.length && k === 1 && last?.k === "tuple") s = { k: "tuple", xs: [...last.xs].reverse() }; // `(x, y)` then `(y, x)`: ambiguous between them
    else s = sigTree(c);
    sigs.push(s);
  }
  let call: number[][];
  const [s0, s1] = sigs;
  if (s0 !== undefined && s1 !== undefined && s0.k === "tuple" && s0.xs.length === 2 && treeEq(s1, { k: "tuple", xs: [...s0.xs].reverse() }) && d(c, 1) === 0) {
    const first = [ix([0, 1], d(c, 1))];
    call = [first, [ix([0, 1], d(c, 1))]];
  } else if (d(c, 4) > 0) {
    const s = ix(sigs, d(c, sigs.length - 1));
    call = elems(s).map((e) => callElem(c, e));
    if (s.k === "va") {
      const rest = s.rest;
      call.push(...range(d(c, 2)).map(() => callElem(c, rest)));
    }
  } else call = range(d(c, 3)).map(() => [ix(CALL_LEAVES, d(c, CALL_LEAVES.length - 1))]);
  call = call.slice(0, 4); // the tuple op takes at most 4
  const out = [n];
  for (const s of sigs) msEmit(s, out);
  for (const e of call) out.push(...e);
  out.push(32 + call.length);
  return new Program(out);
}

/**
 * A `wdispatch` case (#1234): a `where` signature and a call as a `subenv` case draws them (the call is
 * its left side), then 0 to 2 signatures without binders, defined after it: the call's own type (so both
 * apply, and specificity decides), or a drawn one (`sigTree`).
 */
export function genWdispatchProgram(c: Choices): Program {
  const p = genSubenvProgram(c).bytes;
  const n = p[0] as number;
  const sep = p.indexOf(SEP);
  if (sep < 0) throw new Error("ValueError: subsequence of bytes not found");
  const codes = p.slice(1, 1 + n);
  const left = p.slice(1 + n, sep);
  const body = p.slice(sep + 1);
  const m = d(c, 2);
  const out = [n, ...codes, m];
  for (const _ of range(m)) {
    if (d(c, 1)) out.push(...left);
    else msEmit(sigTree(c), out);
  }
  out.push(...left, SEP, ...body);
  return new Program(out);
}

/**
 * A value for `typeof` (#652): leaves (`1`, `1.0`, `true`, `nothing`, `1:3`, five types) and tuples of up
 * to 4, nested, starting with a leaf (byte 0, `1`, among them: a `Program` keeps it, #1657).
 */
export function genValueProgram(c: Choices): Program {
  const out = [d(c, 9)];
  for (const _ of range(d(c, 10))) out.push(d(c, 2) > 0 ? d(c, 9) : 32 + d(c, 4));
  return new Program(out);
}

/**
 * A value for `vhash` (#1652): `typeof`'s leaves and twelve more (`-1`, `false`, `-0.0`, `:a`, `:b`, `+`,
 * `1.5`, and instances of structs of `Main`), tuples of up to 4 and `Q(x)` around any, nested; it starts
 * with a leaf.
 */
export function genVhashProgram(c: Choices): Program {
  const out = [d(c, 21)];
  for (const _ of range(d(c, 10))) {
    const k = d(c, 5);
    out.push(k > 1 ? d(c, 21) : k === 1 ? 40 : 32 + d(c, 4));
  }
  return new Program(out);
}

/**
 * A `UnionAll` for `gthash` (#1652): 1 or 2 binders, each bounded none, `<:Integer` or `>:Integer`, over a
 * body of leaves (no `Union{}`), variables, tuples, `Vararg` tuples, `Type{…}` and `AbstractVector{…}`.
 * Each binder's variable occurs (Julia drops a binder whose variable doesn't), and no union is built, as
 * the driver doesn't normalize one.
 */
export function genGthashProgram(c: Choices): Program {
  const n = 1 + d(c, 1);
  const out = [n, ...range(n).map(() => d(c, 2))];
  let depth = 0;
  for (const k of range(n)) {
    out.push(80 + k);
    depth += 1;
  }
  for (const _ of range(d(c, 8))) {
    const r = d(c, 5);
    if (r === 0) {
      out.push(ix([0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15], d(c, 14)));
      depth += 1;
    } else if (r === 1) {
      out.push(80 + d(c, n - 1));
      depth += 1;
    } else if (r === 2 && depth >= 1) out.push(d(c, 1) ? 64 : 96);
    else if (r === 3) {
      const m = d(c, Math.min(depth, 4));
      out.push(32 + m);
      depth = depth - m + 1;
    } else if (r === 4 && depth >= 1) {
      const m = d(c, Math.min(depth - 1, 3));
      out.push(48 + m);
      depth = depth - m;
    }
  }
  // Gather everything left into one tuple, so every variable stays in the body; a body that is a bare
  // variable goes in a tuple too, as Julia makes `T where lb<:T<:ub` its upper bound.
  while (depth > 1) {
    const m = Math.min(depth, 4);
    out.push(32 + m);
    depth = depth - m + 1;
  }
  const lastByte = ix(out, -1);
  if (80 <= lastByte && lastByte < 80 + n) out.push(33);
  return new Program(out);
}

export const GENERATORS: Record<string, ProgramGenerator> = {
  typeprog: genTypeProgram,
  rangeprog: (c) => genTypeProgram(c, true),
  subenvprog: genSubenvProgram,
  subopenprog: genSubopenProgram,
  subinnerprog: genSubinnerProgram,
  subarmprog: genSubarmProgram,
  msprog: genMsProgram,
  dispatchprog: genDispatchProgram,
  wdispatchprog: genWdispatchProgram,
  valueprog: genValueProgram,
  vhashprog: genVhashProgram,
  gthashprog: genGthashProgram,
  gnormprog: genGnormProgram,
};

export const CRATE: Crate = {
  driver: `//${cratePath("types")}/driver:types_driver_unproved`,
  binary: `bazel-bin/${cratePath("types")}/driver/types_driver_unproved`,
  ops: {
    normal: ["rangeprog"],
    idem: ["rangeprog"],
    sub: ["rangeprog"],
    meet: ["msprog"],
    ms: ["msprog"],
    dispatch: ["dispatchprog"],
    wdispatch: ["wdispatchprog"],
    typeof: ["valueprog"],
    vhash: ["vhashprog"],
    gthash: ["gthashprog"],
    flags: ["rangeprog"],
    thash: ["rangeprog"],
    layout: ["typeprog"],
    subenv: ["subenvprog"],
    subopen: ["subopenprog"],
    gnorm: ["gnormprog"],
    subinner: ["subinnerprog"],
    subarm: ["subarmprog"],
  },
};

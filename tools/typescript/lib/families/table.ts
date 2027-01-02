// The methods that the generator is asked for, in order of dependence, each with what a reader wants to know of its result.
import { type Kind, type Method, idOf } from "./evaluate";
import { type V, abs, even, not, bool, flag, is, le, lit, lt, name, neg, num, or, pick, and, same } from "./terms";

const x = name("x"), y = name("y"), nought = lit(0), p = flag("x"), q = flag("y");
const T: Kind = "T", I: Kind = "int64", B: Kind = "bool", C: Kind = "chr", M: Kind = "missing";
/** The laws of one generated file: `name` is the module's, `words` its first line. */
export interface File { name: string; words: string; methods: Method[] }
const m = (f: string, args: Kind[], more: Partial<Method> = {}): Method => ({ f, id: idOf(f) + (more.join || !more.only ? "" : "_" + more.only), args, ...more });
/** The same functions of other arguments: their laws' names end in `tail`. */
const all = (fs: string, args: Kind[], tail = ""): Method[] => fs.split(" ").map(f => m(f, args, { id: idOf(f) + tail }));
/** A method with a law for each half of the types, and their common law. */
const joined = (f: string, args: Kind[], result: V, signed: Partial<Method>, unsigned: Partial<Method>): Method[] =>
  [m(f, args, { only: "signed", result, ...signed }), m(f, args, { only: "unsigned", result, ...unsigned }), m(f, args, { join: true, result })];

const pair = [T, T];
export const files: File[] = [
  {
    name: "FamilyOrders", words: "signs and orders of Julia's integers.", methods: [
      m("getproperty", ["core", "ifelse"], { id: "core_choice", named: true }), m("ifelse", [B, T, T]), m("ifelse", [B, B, B], { id: "ifelse_bool" }), m("ifelse", [B, C, C], { id: "ifelse_chr" }),
      ...all("isunordered", [T]), ...all("> >= != isless isequal in ∈ ∋ ∌ ∉ isgreater +% -% *%", pair), m("!=", [B, B], { id: "unequal_bool" }),
      m("-%", [T], { id: "turned" }),
      ...joined("signbit", [T], bool(lt(x, nought)), {}, { bridge: "ap bool (sym (ig.unsigned-sign T x s a))" }),
      ...joined("flipsign", pair, num("T", pick(lt(y, nought), neg(x), x)), {}, {}),
      ...joined("abs", [T], num("T", abs(x)), { bridge: "ap (num T) (ig.size-by-sign x)" }, { bridge: "ap (num T) (ig.unsigned-size T x s a)" }),
      m("copysign", pair, { only: "unsigned", result: num("T", x), bridge: "ap (λ q. num T (cond (not (beq q (ltb_ℤ y (pos 0)))) (neg_ℤ x) x)) (ig.unsigned-sign T x s a) ∙ ap (λ q. num T (cond (not (beq false q)) (neg_ℤ x) x)) (ig.unsigned-sign T y s b)" }),
      m("signequal", pair), m("cmp", pair, { result: num("int64", pick(lt(x, y), lit(-1), pick(lt(y, x), lit(1), nought))) }),
      m("promote_type", ["type", "type"], { id: "common_type" }), m("min", pair), m("max", pair), m("minmax", pair), m("isnegative", [T], { only: "signed" }), m(">", [T, I], { id: "greater_int" }), ...all(">= != isless isequal in ∈", [T, I], "_int"), ...all("> >= != isless isequal in ∈", [I, T], "_of_int"), m("ispositive", [T]),
      ...all("conj adjoint transpose real identity copy abs2 isinteger isfinite isreal isnan isinf isempty size axes ndims", [T]),
      ...all("muladd fma", [T, T, T]), m("negate", [T], { only: "signed" }),
    ],
  },
  {
    name: "FamilyZeros", words: "zeros, evenness and sizes of Julia's integers.", methods: [
      m("getproperty", ["core", "sizeof"], { id: "core_bytes", named: true }), m("sizeof", [T]),
      m("oftype", [T, I], { only: "int64", result: num("T", y), bridge: "cv.same-number T y s" }), m("oftype", [T, I], { only: "sized", result: num("T", y) }), m("oftype", [T, I], { join: true, result: num("T", y) }),
      ...all("zero iszero imag", [T]), m("rem", [T, "type"], { id: "rem_same" }), m("iseven", [T], { result: bool(even(x)), bridge: "ap bool (cv.rest-zero x)" }), m("isodd", [T], { result: bool(not(even(x))), bridge: "ap (λ q. bool (not q)) (cv.rest-zero x)" }),
      ...all("one oneunit isone sign widen", [T]), m("clamp", [T, T, T]),
    ],
  },
  {
    name: "FamilyBits", words: "the bits of Julia's integers.", methods: [
      ...all("count_ones leading_zeros trailing_zeros count_zeros leading_ones trailing_ones top_set_bit", [T]),
    ],
  },
  {
    name: "FamilyBools", words: "`Bool` as a number.", methods: [
      ...all("isunordered", [B]), ...all("> >= isless isequal isgreater", [B, B]),
      ...all("conj adjoint transpose real identity copy abs abs2 sign isone iszero signbit isinteger isfinite isreal isnan isinf", [B]),
      m("max", [B, B], { result: bool(or(p, q)), bridge: "cases" }), m("min", [B, B], { result: bool(and(p, q)), bridge: "cases" }),
    ].map(v => ({ ...v, id: v.id + "_bool" })),
  },
  {
    name: "FamilyChars", words: "the order of Julia's characters.", methods: [
      ...all("isless != > >= isequal max min", [C, C]), ...all("identity copy", [C]),
    ].map(v => ({ ...v, id: v.id + "_chr" })),
  },
  {
    name: "FamilyMissing", words: "what Base's functions make of `missing`.", methods: [
      ...all("! - ~ + abs abs2 adjoint conj float imag inv iseven isfinite isinf isinteger isnan isnegative isodd ispositive isreal iszero oneunit real sign transpose zero", [M], "_m"),
      ...all("+ - * / ^ == < & | xor min max div mod rem != > >= isequal isless", [M, M], "_mm"),
      m("ifelse", [B, M, B], { id: "missing_if" }), m("ifelse", [B, B, M], { id: "missing_unless" }),
      ...all("& | xor", [M, B], "_mb"), ...all("& |", [B, M], "_bm"),
      ...all("+ - * / ^ == < min max div mod rem != > >= isequal isless", [M, T], "_mx"),
      ...all("+ - * / ^ == < min max div mod rem != > >= isequal isless", [T, M], "_xm"),
    ],
  },
];
void [I, is, le, same];

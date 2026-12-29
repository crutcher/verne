/** Import cases with Bun. Each Julia body ends in (observation, prediction).
 * Predictions use the rulebook's laws, including the corrections it calls for.
 * No case collects a long range or relies on a particular compiler estimate.
 */
export const cases: { a: string, b: string, id: string, law: string, body: string }[] = [];

function add(a: string, b: string, id: string, law: string, body: string) {
  cases.push({ a, b, id: "num_" + id, law, body });
}

// The long input may report length 4, 0, -1 or typemin(Int). A zip has at
// most two pairs. Measure its consumption separately with a stateful input.
// Never collect the zip, since a collector might allocate from its length.
for (const [tag, range] of [
  ["short", "1:4"],
  ["full", "typemin(Int):typemax(Int)"],
  ["almost", "typemin(Int):(typemax(Int)-1)"],
  ["half", "0:typemax(Int)"],
] as const) {
  for (const n of [0, 2]) {
    add("length_wraps", "zip_leaves_next", `zip_${tag}_${n}`,
      "A short zip reports the number consumed from its longer input.",
      `r = ${range}
s = Iterators.Stateful(r)
for _ in zip(s, 1:${n})
end
((length(zip(r, 1:${n})), first(s)), (${n}, first(r) + ${n}))`);

    add("length_wraps", "empty_enumerate", `take_${tag}_${n}`,
      "The length of a short enumerated prefix counts just that prefix.",
      `r = ${range}
prefix = Iterators.take(enumerate(r), ${n})
((length(prefix), iterate(prefix) === nothing), (${n}, ${n === 0}))`);
  }

  add("length_wraps", "empty_enumerate", "last_zip_" + tag,
    "The last pair of a two-pair zip has enumeration index two.",
    `r = ${range}
z = zip(enumerate(r), 1:2)
v = try
    last(z)
catch e
    e isa BoundsError || rethrow()
    :bounds
end
(v, ((2, first(r) + 1), 2))`);

  add("length_wraps", "descending_slice", "slice_" + tag,
    "A descending slice reads the same three positions as scalar indices.",
    `r = ${range}
v = try
    t = r[3:-1:1]
    (t[1], t[2], t[3])
catch e
    e isa BoundsError || rethrow()
    :bounds
end
(v, (r[3], r[2], r[1]))`);

  add("length_wraps", "cycle_once", "cycle_" + tag,
    "The first element of a range survives one finite cycle.",
    `r = ${range}
c = Iterators.cycle(r, 1)
v = try
    Iterators.nth(c, 1)
catch e
    e isa BoundsError || rethrow()
    :bounds
end
(v, first(r))`);
}

// Which argument reaches U if substituting for S erases T? A union can
// erase a free parameter too. Keep the unaffected branch for each shape.
const classify = `kind(::Type{T}) where T = 1
kind(::DataType) = 2
kind(::Type{T}) where {T<:Integer} = 3`;

for (const [tag, head, arg, result, slug] of [
  ["unit", "NTuple{S,T}", "length(1:1)", "Tuple{Int}", "length_wraps"],
  ["wrapped", "NTuple{S,T}", "length(typemin(Int):typemax(Int))", "Tuple{}", "length_wraps"],
  ["narrow", "Union{S,T}", "promote_type(Int,Int8)", "Int", "promotion_to_any"],
  ["wide", "Union{S,T}", "promote_type(Int,String)", "Any", "promotion_to_any"],
  ["nested", "Union{S,Tuple{T}}", "Any", "Any", "tuple_and_vector"],
] as const) {
  add("alias_zero_length", slug, "tail_" + tag,
    "Simplifying the first field of the alias leaves its vector element type alone.",
    `F{S,T,U} = Tuple{${head},Vector{U}}
V = F{${arg},Int,Float64}
(V === Tuple{${result},Vector{Float64}}, true)`);

  add("alias_zero_length", "datatype_method", "method_" + tag,
    "The final alias argument selects the method on the second field type.",
    `${classify}
F{S,T,U} = Tuple{${head},U}
V = F{${arg},Int,Float64}
(kind(fieldtype(V, 2)), 2)`);

  add("alias_zero_length", "tuple_of_a_type", "singleton_" + tag,
    "A singleton field in the alias still names its last type argument.",
    `F{S,T,U} = Tuple{${head},Type{U}}
V = F{${arg},Int,Float64}
W = fieldtype(V, 2)
((Float64 isa W, Int isa W, typeof((Float64,)) <: Tuple{W}), (true, false, false))`);

  // Int satisfies U's upper bound. Passing Float64 in the final slot must
  // fail even when a substitution earlier in the list removes T.
  add("alias_zero_length", "tuple_and_vector", "bounded_" + tag,
    "The element type in the alias must still satisfy its declared upper bound.",
    `F{S,T,U<:Integer} = Tuple{${head},Vector{U}}
v = try
    F{${arg},Int,Float64}
    false
catch e
    e isa TypeError || rethrow()
    true
end
(v, true)`);
}

for (const n of [0, 1]) {
  for (const [id, value, valid] of [
    ["type", "Int", true],
    ["number", "(1,)", true],
    ["boxed", "(Int,)", false],
    ["nested", "(a=(Int,),)", false],
  ] as const) {
    add("alias_zero_length", "type_in_value_tuple", `val_${n}_${id}`,
      "The last alias parameter obeys the same restrictions as a direct Val argument.",
      `F{N,T,U} = Tuple{NTuple{N,T},Val{U}}
v = try
    fieldtype(F{${n},Float64,${value}}, 2) === Val{${value}}
catch e
    e isa TypeError || rethrow()
    :rejected
end
(v, ${valid ? "true" : ":rejected"})`);
  }

  add("alias_zero_length", "parameter_without_value", "vararg_" + n,
    "An empty first field leaves its element parameter unbound but the second field binds U.",
    `F{N,T,U} = Tuple{NTuple{N,T},U}
f(::Type{F{N,T,U}}) where {N,T,U} = (@isdefined(T), U === Float64)
(f(F{${n},Int,Float64}), (${n !== 0}, true))`);
}

// Every element type appears in the witness. Each branch of R omits one.
// Check the same subset question under both variance rules.
for (const [id, p, q, r, witness] of [
  ["integers", "Int8", "Int16", "Int32", "(Int8(1), Int16(1), Int32(1))"],
  ["mixed", "Int", "Float64", "Bool", "(1, 1.0, true)"],
  ["tuples", "Tuple{Int}", "Tuple{Float64}", "Tuple{Bool}", "((1,), (1.0,), (true,))"],
] as const) {
  const definitions = `P, Q, D = ${p}, ${q}, ${r}
A, B, C = Union{P,Q}, Union{P,D}, Union{Q,D}
S = NTuple{3,Union{P,Q,D}}
R = Union{NTuple{3,A},NTuple{3,B},NTuple{3,C}}
x = ${witness}`;
  for (const [shape, left, right] of [
    ["tuple", "Tuple{S}", "Tuple{R}"],
    ["vector", "Vector{S}", "Vector{R}"],
    ["bound", "Vector{S}", "Vector{<:R}"],
    ["inner", "Tuple{Vector{S}}", "Tuple{Vector{R}}"],
  ] as const) {
    add("tuple_of_unions", "tuple_and_vector", `subset_${id}_${shape}`,
      "The witness distinguishes the two types even inside a tuple or a vector.",
      `${definitions}
((x isa S, x isa R, ${left} <: ${right}), (true, false, false))`);
  }
  add("tuple_of_unions", "tuple_of_a_type", "singleton_subset_" + id,
    "A type with an extra inhabitant cannot match the other singleton type.",
    `${definitions}
((x isa S, x isa R, S isa Type{R}), (true, false, false))`);
}

// The right neighbor of 1 is 1 + 2^(1-p), for precision p.
// 1 + 1/(2^p + 1) lies below the midpoint. In the other direction,
// 1 + 2^(-p) + 2^(-q) lies above it but can round to the midpoint on
// the way through a wider float. Negation reflects both distances.
for (const [id, type, num, den, above] of [
  ["half", "Float16", "2^25 + 2^14 + 1", "2^25", true],
  ["single", "Float32", "2^24 + 2", "2^24 + 1", false],
  ["wide_single", "Float32", "Int128(2)^54 + 2^30 + 1", "Int128(2)^54", true],
  ["double", "Float64", "2^53 + 2", "2^53 + 1", false],
  ["tie", "Float64", "2^53 + 1", "2^53", false],
] as const) {
  for (const sign of ["", "-"]) {
    const tag = (sign ? "negative_" : "positive_") + id;
    const fraction = `p, d = ${sign}(${num}), ${den}
q = p // d`;
    const next = `nextfloat(one(${type}))`;
    const nearest = sign + (above ? next : `one(${type})`);
    const intermediate = id === "half" || id === "single" ? "Float32" : "Float64";
    const loss = id === "double" || id === "single" ? "(0, 1)" : "(1, 0)";
    add("fraction_to_float", "integer_to_float", "fraction_" + tag,
      "Conversion rounds the exact fraction to the nearest float, breaking ties toward even.",
      `${fraction}
loss = (abs(p) - Int(abs(${intermediate}(p))), d - Int(${intermediate}(d)))
((loss, ${type}(q)), (${loss}, ${nearest}))`);

    add("fraction_to_float", "field_assignment_value", "fraction_field_" + tag,
      "A field rounds the fraction while the assignment returns the exact fraction.",
      `mutable struct Cell
    x::${type}
end
${fraction}
c = Cell(0)
y = (c.x = q)
((c.x, y === q), (${nearest}, true))`);

    add("fraction_to_float", "div_and_slash", "fraction_div_" + tag,
      "Truncating at the next float above one distinguishes the two nearest candidates.",
      `${fraction}
(Int(div(abs(${type}(q)), ${next})), ${above ? 1 : 0})`);
  }
}

for (const [type, precision] of [["Float16", 11], ["Float32", 24], ["Float64", 53]] as const) {
  for (const [offset, rounded] of [[1, 0], [2, 2], [3, 4]] as const) {
    const tag = type.toLowerCase() + "_" + offset;
    add("integer_to_float", "local_type_each_time", "round_" + tag,
      "Changing a local declaration to a float rounds the next write to the nearest even neighbor.",
      `target = Int
function probe(x)
    y::target = x
    before = y
    global target = ${type}
    y = x
    (before === x, y isa ${type}, Int(y) - 2^${precision})
end
(probe(2^${precision} + ${offset}), (true, true, ${rounded}))`);
    add("integer_to_float", "bigint_tuple_identity", "identity_" + tag,
      "Conversion to a float erases the identity of two separately allocated large integers.",
      `a, b = (big(2^${precision} + ${offset}),), (big(2^${precision} + ${offset}),)
x, y = (${type}(a[1]),), (${type}(b[1]),)
((a === b, x === y, Int(x[1]) - 2^${precision}), (false, true, ${rounded}))`);
  }
}

for (const [bits, hex, magnitude] of [
  [8, "80", 128], [16, "8000", 32768], [32, "80000000", 2147483648],
] as const) {
  const type = "Int" + bits;
  add("divide_after_widening", "space_after_sign", "parse_" + bits,
    "A spaced hexadecimal minimum can be negated by division with a wider divisor.",
    `x = parse(${type}, "- 0x${hex}")
((x === typemin(${type}), div(x, -1)), (true, ${magnitude}))`);

  add("divide_after_widening", "field_assignment_value", "narrow_" + bits,
    "A widened quotient too large for its original field leaves the field unchanged.",
    `mutable struct Cell
    x::${type}
end
c = Cell(typemin(${type}))
v = try
    c.x = div(c.x, -1)
    false
catch e
    e isa InexactError || rethrow()
    true
end
((v, c.x), (true, -${magnitude}))`);

  add("divide_after_widening", "keyword_type_errors", "keyword_" + bits,
    "The widened quotient fails a narrow keyword check differently as a default and as an argument.",
    `f(x::T; y::T=div(x, -1)) where T = y
function failure(call)
    try
        call()
        :ok
    catch e
        nameof(typeof(e))
    end
end
x = typemin(${type})
((failure(() -> f(x)), failure(() -> f(x; y=div(x, -1)))), (:MethodError, :TypeError))`);
}

// A value can be a parameter to Val yet be invalid for another constructor.
// Demand the same error whether the applied type is read or discarded.
// See Julia's test/namedtuple.jl, tests for invalid types at the start.
function checkApplication(tag: string, partner: string, expr: string, arg: string, result: string) {
  const status = result.startsWith(":") ? result : ":ok";
  add("catch_negative_length", partner, "apply_" + tag,
    "Discarding a constructed type preserves the checks on its arguments.",
    `function discard(p)
    try
        ${expr}
        :ok
    catch e
        nameof(typeof(e))
    end
end
function inspect(p)
    try
        fieldcount(${expr})
    catch e
        nameof(typeof(e))
    end
end
v = ${arg}
((Val{v} isa Type, discard(v), inspect(v)), (true, ${status}, ${result}))`);
}
for (const [tag, arg, result] of [
  ["distinct", "(:a,:b)", "2"],
  ["duplicate", "(:a,:a)", ":ErrorException"],
  ["few", "(:a,)", ":ErrorException"],
  ["many", "(:a,:b,:c)", ":ErrorException"],
  ["integer", "(:a,1)", ":TypeError"],
  ["nested", "(:a,(:b,))", ":TypeError"],
] as const) {
  checkApplication("names_" + tag, "type_in_value_tuple", "NamedTuple{p,Tuple{Int,Int}}", arg, result);
}
for (const [tag, slug, arg, result] of [
  ["zero", "length_wraps", "length(typemin(Int):typemax(Int))", "0"],
  ["negative", "length_wraps", "length(typemin(Int):(typemax(Int)-1))", ":ErrorException"],
  ["float", "integer_to_float", "Float64(1)", ":TypeError"],
  ["small", "space_after_sign", 'parse(Int8, "+ 0x01")', ":TypeError"],
  ["widened", "divide_after_widening", "div(Int8(-1), -1)", "1"],
  ["tuple", "type_in_value_tuple", "(1,)", ":TypeError"],
] as const) {
  checkApplication("arity_" + tag, slug, "NTuple{p,Int}", arg, result);
}

// Only false is a strong zero. A field can turn an integer into a Bool or
// a Bool into an integer while its assignment still returns the input.
for (const [tag, other, zero] of [
  ["positive", "Inf", "0.0"], ["negative", "-Inf", "-0.0"],
] as const) {
  for (const [id, type, rhs, raw, stored] of [
    ["boolean", "Bool", "0", "NaN", zero],
    ["integer", "Int", "false", zero, "NaN"],
    ["float", "Float64", "false", zero, "NaN"],
  ] as const) {
    add("false_times_infinity", "field_assignment_value", `zero_${tag}_${id}`,
      "Only the Boolean operand gives a signed zero when multiplied by infinity.",
      `mutable struct Cell
    x::${type}
end
c = Cell(1)
v = (c.x = ${rhs})
((v * ${other}, ${other} * c.x), (${raw}, ${stored}))`);
  }
  add("false_times_infinity", "unsafe_trunc_nan", "trunc_" + tag,
    "Truncating a strong zero gives zero while a NaN guarantees only the integer type.",
    `x = ${other}
((unsafe_trunc(Int, false * x), unsafe_trunc(Int, 0 * x) isa Int), (0, true))`);

  add("false_times_infinity", "type_in_value_tuple", "sign_" + tag,
    "A tuple used as a parameter preserves the sign of a floating zero.",
    `x = false * ${other}
((Val{(x,)} === Val{(0.0,)}, Val{(x,)} === Val{(-0.0,)}), (${tag === "positive"}, ${tag === "negative"}))`);

  add("false_times_infinity", "sum_missing", "missing_" + tag,
    "Removing missing values leaves the sole strong zero with its sign.",
    `v = [missing, false * ${other}]
((ismissing(sum(v)), sum(skipmissing(v))), (true, ${zero}))`);
}

// The two large terms cancel exactly. Adding 1 to either large term
// first loses the unit. Both groupings are allowed by the sum rule.
for (const [id, type, exponent] of [["single", "Float32", 25], ["double", "Float64", 54]] as const) {
  for (const [order, terms] of [["middle", "x, missing, -x, u"], ["last", "u, -x, x, missing"]] as const) {
    add("sum_grouping", "sum_missing", `cancel_${id}_${order}`,
      "The sum propagates missing and either grouping of the remaining terms is allowed.",
      `x = ${type}(2^${exponent})
u = one(x)
v = [${terms}]
y = sum(skipmissing(v))
((ismissing(sum(v)), y == 0 || y == 1), (true, true))`);
  }
}

for (const [tag, type, value, method] of [
  ["integer", "Int", "1", 3], ["float", "Float64", "1.0", 2], ["type", "DataType", "Int", 2],
] as const) {
  add("datatype_method", "parameter_without_value", "bound_" + tag,
    "Only a populated tuple provides a type to dispatch on.",
    `${classify}
f(::Tuple{Vararg{T}}) where T = @isdefined(T) ? kind(T) : 0
((f(()), f((${value},))), (0, ${method}))`);

  add("tuple_of_a_type", "parameter_without_value", "element_" + tag,
    "A populated tuple binds its element type even when the element itself is a type.",
    `f(::Tuple{Vararg{T}}) where T = @isdefined(T) && T === ${type}
((f(()), f((${value},))), (false, true))`);
}

add("lower_bound_unbound", "tuple_and_vector", "invariant",
  "An invariant vector binds its element type and rejects one outside the lower bound.",
  `scalar(x::T) where {T>:Int} = @isdefined(T)
vector(x::Vector{T}) where {T>:Int} = @isdefined(T)
((scalar(1.0), applicable(vector, Float64[]), vector(Real[])), (false, false, true))`);

add("lower_bound_unbound", "integer_to_float", "lower_round",
  "Converting the integer to a float can leave the lower-bounded parameter unbound.",
  `f(x::T) where {T>:Int} = @isdefined(T)
x = 2^54 + 3
y = Float64(x)
((f(x), f(y), Int(y) - x), (true, false, 1))`);

for (const type of ["Real", "Number", "Integer", "AbstractFloat"]) {
  add("one_abstract_type", "datatype_method", "one_" + type.toLowerCase(),
    "Dispatch follows the actual type of the identity returned for an abstract type.",
    `${classify}
x = one(${type})
((x == 1, kind(typeof(x))), (true, x isa Integer ? 3 : 2))`);
}

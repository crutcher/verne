const group1: Record<string, string[]> = {
  integer_to_float: [
    `f(x) = Int(Float64(x)) - x
for d in (2, 6, -2, -6)
    println(f(d > 0 ? 2^54 + d : -2^54 + d))
end`,
    `f(x) = UInt64(Float64(x)) - x
println(f(0x8000000000000401))`,
    `f(x) = Float32(x) > Float32(Float64(x))
println(f(2^54 + 2^30 + 1))`,
  ],
  keep_iterable: [
    `function f(xs)
    for xs in xs
        println(xs)
    end
end
f((true, 2, 3.5))`,
    `function f(xs)
    clear = () -> (xs = ())
    for x in xs
        clear(); println(x)
    end
end; f((3.5, 4.5))`,
    `function f(xs)
    for x in xs, y in xs
        println(x + y)
        xs = (10,)
    end
end; f((1, 2))`,
  ],
  keyword_type_errors: [
    `f(x; y::Int=true) = y
for g in (() -> f(2), () -> f(2; y=true))
    try println(g()) catch e
        println(e isa MethodError); println(e isa TypeError)
    end
end`,
    `f(x::T; y=2.0, z::T=y) where {T} = z
for g in (() -> f(1), () -> f(1; z=2.0))
    try println(g()) catch e
        println(e isa MethodError); println(e isa TypeError)
    end
end`,
    `f(x::T; y::T=1) where {T} = y
for k in ((;), (y=1,))
    try println(f(false; k...)) catch e
        println(e isa MethodError); println(e isa TypeError)
    end
end`,
  ],
  local_type_each_time: [
    `function f(T)
    x::T = 1
    T = Bool
    x = 0
    println(x)
end; f(Float64)`,
    `function f(T)
    x::T = 1
    store = y -> (x = y)
    T = Float64
    println(store(2)); println(x)
end; f(Int)`,
    `function f()
    i = 0; local x::(i == 1 ? Int : Float64)
    while i < 2
        i += 1; x = i; println(x)
    end
end; f()`,
  ],
  skip_keeps_indices: [
    `function f(a)
    s = skipmissing(a)
    k = first(keys(s))
    println(k[1]); println(k[2]); println(first(eachindex(s)))
end
f([missing 2; missing 3])`,
    `function f(a)
    for i in eachindex(skipmissing(a))
        println(i)
    end
end
f([missing false; true missing])`,
    `function f(a)
    s = skipmissing(a)
    for k in keys(s)
        println(s[k]); println(k[1] + 10*k[2])
    end
end; f([missing 4.5; 1.5 missing])`,
  ],
  comprehension_of_vectors: [
    `function f(n)
    xs = [[i, i] for i in 1:n]
    xs[1][1] = 9
    println(xs[2][1])
end
f(2)`,
    `f(xs) = [[x] for x in xs]
ys = f((true, 2.5))
println(ys[1][1] === true)
println(ys[2][1])`,
    `f(n) = [[j for j in 1:i] for i in 1:n]
xs = f(3)
println(length(xs[1]))
println(xs[3][2])`,
  ],
  mixed_arguments: [
    `f(x, y; a) = println(y)
mark(x) = (println(x); x)
g() = f(mark(1), a=mark(2.5), mark(3))
g()`,
    `f(x, y; a, b) = println(b)
mark(x) = (println(x); x)
g() = f((mark(1),)..., b=mark(2), mark(3); a=mark(4))
g()`,
    `f(x; a) = println(a)
mark(x) = (println(x); x)
g() = f(mark(true); (a=mark(2),)..., a=mark(3))
g()`,
  ],
  unselected_branch: [
    `f(xs, i) = i == 1 ? xs[i] : xs[i - 1]
for i in 1:2
    println(f((2.5,), i))
end`,
    `function f(b)
    i = 1
    x = b ? true : (false,)[(i += 1)]
    println(i); println(x)
end
f(true)`,
    `f(xs) = b -> b ? xs[0] : xs[1]
pick = f((false,))
println(pick(false))`,
  ],
  promotion_to_any: [
    `function f(x, y)
    println(promote_type(typeof(x), typeof(y)) === Any)
    try promote(x, y); println(false) catch e
        println(e isa ErrorException)
    end
end; f("a", true)`,
    `struct A end
struct B end
function f(x, y)
    println(promote_type(typeof(x), typeof(y)) === Any)
    try promote(x, y); println(false) catch e; println(e isa ErrorException); end
end; f(A(), B())`,
    `function f(x, y, z)
    println(promote_type(typeof(x), typeof(y), typeof(z)) === Any)
    try promote(x, y, z); println(false) catch e
        println(e isa ErrorException)
    end
end; f(1, 2.0, "a")`,
  ],
  unsafe_trunc_nan: [
    `f(x) = unsafe_trunc(Int, x) isa Int
println(f(0.0 / 0.0))`,
    `f(x) = unsafe_trunc(Int32, x) isa Int32
for x in (NaN32, -NaN32)
    println(f(x))
end`,
    `f(T) = x -> unsafe_trunc(T, x)
g = f(UInt64)
println(g(NaN) isa UInt64)`,
  ],
};
const group2: Record<string, string[]> = {
  space_after_sign: [
    `f(s) = parse(Int16, s)
println(f("- 0x8000"))`,
    `f(s) = parse(Int, s)
println(f("-\\u00a00xff"))`,
    `for s in ("- 0x80", "- 0x81")
    println(tryparse(Int8, s) === nothing)
end`,
  ],
  string_macro_suffix: [
    `macro t_str(s, flag)
    flag isa Float64
end
f() = t"x"10.0
println(f())`,
    `macro t_str(s, flag)
    flag
end
f(x) = t"x"0x0a === x
println(f(0x0a))`,
    `macro t_str(s, flag)
    flag isa String
end
f() = t"x"end
println(f())
println(t"x"2)`,
  ],
  sum_missing: [
    `f(a) = sum(a) === missing
println(f([missing, false, true]))`,
    `f(a) = sum(skipmissing(a))
a = Union{Missing,Int}[missing, missing]
println(sum(a) === missing)
println(f(a))`,
    `f(a) = sum(skipmissing(a)) === 0.0
a = [1.5, missing, -1.5]
println(sum(a) === missing)
println(f(a))`,
  ],
  lower_bound_unbound: [
    `f(x::T) where {T>:Int} = T
try
    println(f(true) === Bool)
catch e
    println(e isa UndefVarError ? 2 : 3)
end`,
    `f(x::T) where {T>:Bool} = @isdefined(T)
println(f(true))
println(f(1))`,
    `f(x::Tuple{T}) where {T>:Int} = @isdefined(T)
println(f((1,)))
println(f((1.0,)))`,
  ],
  type_in_value_tuple: [
    `f(x) = Val{(x,)} isa Type
try
    println(f(Bool))
catch e
    println(e isa TypeError ? 2 : 3)
end`,
    `f(x) = Val{(1, (x,))} isa Type
try
    println(f(Int))
catch e
    println(e isa TypeError ? 2 : 3)
end`,
    `struct Box{N} end
f(x) = try Box{x} isa Type catch e; false end
println(f(Float64))
println(f((:a, 2)))
println(f((:a, Float64)))`,
  ],
  return_skips_else: [
    `function f(x)
    try
        x && return false
    catch; return 1; else; return 2; end
end
println(f(true))`,
    `function f(x)
    try
        return x
    catch; return 2; else; return 3; finally; println(4); end
end
println(f(1.5))`,
    `function f(x)
    for i in 1:2
        try; i == x && return i; catch; return 3; else; println(i); end
    end
end
println(f(2))`,
  ],
  mask_shape: [
    `f(a, mask) = a[mask, :]
b = f([1 2; 3 4], [false, false])
println(size(b, 1))
println(size(b, 2))`,
    `f(a) = a[[false, true, true], :]
b = f([1.0 2.0; 3.0 4.0; 5.0 6.0])
println(size(b, 1))
println(b[2, 1])`,
    `f(a, m) = a[m, m]
b = f([true false; false true], [false, true])
println(ndims(b))
println(b[1, 1])`,
  ],
  two_writes_one_index: [
    `function f(a)
    a[[2, 2]] = a
    return a[2]
end
println(f([false, true]))`,
    `function f(a)
    a[a] = [1, 2, 2]
    return a[2]
end
println(f([2, 2, 1]))`,
    `function f(a)
    a[[2, 1, 2]] = [1.5, 2.5, 3.5]
    return a[2]
end
println(f([0.0, 0.0]))`,
  ],
  empty_enumerate: [
    `f(r) = last(enumerate(r))
println(f(5:2)[1])
println(f(5:2)[2])`,
    `f(r) = last(enumerate(r))[2]
println(f(1:-2:4))`,
    `f(r) = last(enumerate(r))
r = Int8(3):Int8(1)
println(f(r)[2] === Int8(2))`,
  ],
  stack_columns: [
    `f(xs) = stack(xs)
a = f([(true, false), (false, false), (true, true)])
println(size(a, 2))
println(a[1, 3])`,
    `f(xs) = stack(xs, dims=1)
a = f([(1.0, 2.0), (3.0, 4.0)])
println(a[2, 1])`,
    `f(xs) = stack(xs)
a = f([(1, 2.5), (3, 4.5)])
println(a[1, 2] === 3.0)
println(a[2, 1])`,
  ],
};
const group3: Record<string, string[]> = {
  zip_leaves_next: [
    `function f(xs)
    a = Iterators.Stateful(xs)
    for _ in zip(a, (1,)); end
    println(first(a))
end
f((true, 3.5))`,
    `function f()
    a = Iterators.Stateful((1,2))
    b = Iterators.Stateful(())
    iterate(zip(a, b))
    println(first(a))
end; f()`,
    `a = Iterators.Stateful((2, 4))
b = Iterators.Stateful((1,))
f() = iterate(zip(a, b, ()))
f()
println(first(a)); println(first(b))`,
  ],
  divide_after_widening: [
    `f(x, y) = div(x, y)
println(f(typemin(Int16), Int32(-1)))`,
    `function f(x)
    for y in (-1, Int8(-1))
        try println(div(x, y)) catch e; println(e isa DivideError); end
    end
end
f(typemin(Int8))`,
    `f(y) = x -> div(x, y)
g = f(Int128(-1))
println(g(typemin(Int)))`,
  ],
  one_abstract_type: [
    `f(t, x) = one(t) * x
println(f(Integer, Int8(-4)))`,
    `for t in (Real, Number, AbstractFloat)
    println(one(t) == 1)
end`,
    `f(t) = () -> one(t)
g = f(Union{Bool, Int})
println(g() === true)`,
  ],
  tuple_and_vector: [
    `f(x, y) = x <: y
println(f(Tuple{Bool}, Tuple{Integer}))
println(f(Vector{Bool}, Vector{Integer}))`,
    `f(T) = Vector{T} <: Vector{<:Real}
for t in (Int8, Bool, String)
    println(f(t))
end`,
    `f(T) = Tuple{Vector{T}} <: Tuple{Vector{Real}}
println(f(Int))
println(f(Real))`,
  ],
  descending_slice: [
    `f(r) = r[3:-1:1]
println(f(8:-2:4))`,
    `f(x) = x[4:-2:1]
for i in f(1:2:7)
    println(i)
end`,
    `f(r) = r[1:-1:3]
x = f(2.0:1.0:5.0)
println(isempty(x)); println(first(x))`,
  ],
  nextind_past_end: [
    `f(n) = nextind("α", 1, n)
println(f(typemax(Int)))`,
    `for i in (0, 1, 2, 4)
    println(nextind("💡x", i, 4))
end`,
    `f(s) = i -> nextind(s, i, 2)
g = f("α")
println(g(2))`,
  ],
  bigint_tuple_identity: [
    `f(x) = ((x,),) === ((x,),)
println(f(big(7)))`,
    `mutable struct A; x::Int; end
f(x, y) = (x,) === (y,)
a = A(1)
println(f(a, a)); println(f(a, A(1)))`,
    `f(x,y) = (x,) === (y,)
for x in (1, 0)
    println(f(BigInt(x), BigInt(x)))
end`,
  ],
  semicolon_shadow: [
    `f(vcat) = [false; true]
println(f(-)[1])`,
    `function f(x)
    vcat = (a, b) -> a
    println([x; x+1][2])
end; f(1.5)`,
    `function f(hvcat, vcat)
    a = [1 2; 3 4]
    println(a[1,2])
end; f(+, -)`,
  ],
  cycle_once: [
    `f(s) = collect(Iterators.cycle(s, 3))
a = Iterators.Stateful((true, false))
println(length(f(a)))`,
    `function f(xs)
    for x in Iterators.cycle(xs, 2)
        println(x)
    end
end; f(Iterators.Stateful((1.5, 2.5)))`,
    `s = Iterators.Stateful((4,5))
f() = collect(Iterators.cycle(s, 0))
println(isempty(f()))
println(first(s))`,
  ],
  write_after_growth: [
    `function f(a)
    v = reshape(a, 2)
    push!(v, false)
    v[1] = false
    println(a[1])
end; f([true false])`,
    `function f(a)
    v = reshape(a, 2)
    resize!(v, 1)
    v[1] = 7.0
    println(a[1])
end; f([1.0 2.0])`,
    `function f(a)
    v = reshape(a, 2)
    sizehint!(v, 100)
    v[1] = 9
    println(a[1])
end; f([1 2])`,
  ],
};
export const variations = {...group1, ...group2, ...group3};

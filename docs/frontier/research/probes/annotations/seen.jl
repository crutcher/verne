# What a program can see of an annotation that isn't about truth: one line for each, NAME, tab, outcome.
#
#   julia --startup-file=no [FLAG] seen.jl
#
# with, in turn, no flag, --math-mode=ieee, --check-bounds=yes, --check-bounds=no, --inline=no, -O0, --compile=min.
say(name, x) = println(name, '\t', x)

# @fastmath: other operations, chosen by name when the macro is expanded.
plain(a, b) = (a + b) - a
@fastmath fast(a, b) = (a + b) - a
say("(1e16 + 1.0) - 1e16", plain(1e16, 1.0)); say("the same, @fastmath", fast(1e16, 1.0))
is_nan(x) = isnan(x); @fastmath is_nan_fast(x) = isnan(x + 0.0)
say("isnan(NaN)", is_nan(NaN)); say("isnan(NaN + 0.0), @fastmath", is_nan_fast(NaN))
calls(x) = plain(x, 1.0); @fastmath calls_fast(x) = plain(x, 1.0)
say("a function called under @fastmath", calls_fast(1e16))
struct Own; x::Int; end
Base.:+(a::Own, b::Own) = Own(a.x + b.x)
say("@fastmath on a type that knows only +", (@fastmath Own(1) + Own(2)).x)

# @simd: the additions of a loop may be done in another order.
add(v) = (s = 0.0; for i in eachindex(v); s += @inbounds v[i]; end; s)
add_simd(v) = (s = 0.0; @simd for i in eachindex(v); s += @inbounds v[i]; end; s)
const V = [1 / k for k in 1:1000]
say("a sum in a loop", add(V)); say("the same, @simd", add_simd(V))
no_length() = @eval (@simd for x in Iterators.filter(isodd, 1:3); x; end; "runs")
say("@simd over something without a length", try no_length() catch e; string(typeof(e)) end)

# muladd: one rounding or two, as the compiler likes.
say("muladd(0.1, 10.0, -1.0)", muladd(0.1, 10.0, -1.0))
const X = Ref(0.1); say("the same, not known beforehand", (() -> muladd(X[], 10.0, -1.0))())

# @inbounds and @boundscheck.
@inline checked(i) = (@boundscheck i == 1 || error("checked"); "not checked")
@inline further(i) = checked(i)
Base.@propagate_inbounds passed(i) = checked(i)
attempt(f) = try f() catch e; e.msg end
say("a @boundscheck under @inbounds", attempt(() -> @inbounds checked(2)))
say("one call further down", attempt(() -> @inbounds further(2)))
say("one call further down, @propagate_inbounds", attempt(() -> @inbounds passed(2)))
@noinline checked_apart(i) = (@boundscheck i == 1 || error("checked"); "not checked")
say("a @boundscheck under @inbounds, @noinline", attempt(() -> @inbounds checked_apart(2)))

# Hints, seen where a program asks the compiler: the type of an empty result, a backtrace.
g(x) = x + 1; g_wide(@nospecialize x) = x + 1
say("eltype(map(g, Int[]))", eltype(map(g, Int[]))); say("the same, @nospecialize", eltype(map(g_wide, Int[])))
Base.@nospecializeinfer g_infer(@nospecialize x) = x + 1
say("the same, @nospecializeinfer", eltype(map(g_infer, Int[])))
h(x, y) = x === 1 ? y : "s"; k(y) = h(1, y); Base.@constprop :none h_none(x, y) = x === 1 ? y : "s"; k_none(y) = h_none(1, y)
say("a constant argument", eltype(map(k, Int[]))); say("the same, @constprop :none", eltype(map(k_none, Int[])))
m(::Int) = 1; m(::String) = 2; Base.Experimental.@max_methods 1 function n_ end; n_(::Int) = 1; n_(::String) = 2
say("two methods for Any", eltype(map(m, Any[]))); say("the same, @max_methods 1", eltype(map(n_, Any[])))
module Plain; f(x) = x + 1; end
module NoInfer; Base.Experimental.@compiler_options infer=no; f(x) = x + 1; end
say("eltype, @compiler_options infer=no", eltype(map(NoInfer.f, Int[])))
Base.@assume_effects :nothrow claims(x) = error("no"); told(x) = try claims(x); 1 catch; "s" end
say("a false :nothrow, eltype", eltype(map(told, Int[]))); say("and its run", try told(1) catch; "the error passes `try`" end)
@inline in_(x) = stacktrace()[1].inlined; @noinline out_(x) = stacktrace()[1].inlined
frames(x) = (in_(x), out_(x)); say("a frame is marked as inlined: @inline, @noinline", frames(1))

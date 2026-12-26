# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0428 is one program asking for Base.Iterators.nth.
# which on the original calls selected iterators.jl:1814.

# base/operators.jl:988
_stable_typeof(x) = typeof(x)

# base/operators.jl:1187-1199
struct Fix{N,F,T} <: Function
    f::F
    x::T

    function Fix{N}(f::F, x) where {N,F}
        if !(N isa Int)
            throw(ArgumentError(LazyString("expected type parameter in `Fix` to be `Int`, but got `", N, "::", typeof(N), "`")))
        elseif N < 1
            throw(ArgumentError(LazyString("expected `N` in `Fix{N}` to be integer greater than 0, but got ", N)))
        end
        new{N,_stable_typeof(f),_stable_typeof(x)}(f, x)
    end
end

# base/operators.jl:1232
const Fix2{F,T} = Fix{2,F,T}

# base/iterators.jl:1814
# In Main, Base.Fix2 → Fix2.
nth(n::Integer) = Fix2(nth, n)

# Calls
println(nth(1).x)
println(nth(2).x)
println(nth(3).x)
println(nth(4).x)
println(nth(17).x)
println(nth(81).x)
println(nth(1024).x)

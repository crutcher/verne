# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0429 is one program asking for Base.Fix.
# which on the original calls selected operators.jl:1209.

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

# base/operators.jl:1209
(f::Fix{2})(arg; kws...) = f.f(arg, f.x; kws...)

# Calls
println(Fix{2}(==, "a")(""))
println(Fix{2}(==, "a")("a"))
println(Fix{2}(==, "a")("é"))
println(Fix{2}(==, "a")("ab cd"))
println(Fix{2}(==, "a")("βγ"))
println(Fix{2}(==, "a")("a\nb"))

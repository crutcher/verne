# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0072 is one program asking for filter.
# which on the original calls selected array.jl:3128.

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

# base/operators.jl:1227
const Fix1{F,T} = Fix{1,F,T}

# base/array.jl:3128-3130
function filter(f)
    Fix1(filter, f)
end

# Calls
println(filter(!).x(true))
println(filter(x -> x).x(true))
println(filter(x -> !x).x(true))
println(filter(x -> x == false).x(true))
println(filter(x -> x != false).x(true))

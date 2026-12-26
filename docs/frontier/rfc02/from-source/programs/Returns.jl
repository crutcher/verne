# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0555 is one program asking for Returns.
# which on the original calls selected operators.jl:1017.

# base/operators.jl:988
_stable_typeof(x) = typeof(x)

# base/operators.jl:1014-1018
struct Returns{V} <: Function
    value::V
    Returns{V}(value) where {V} = new{V}(value)
    Returns(value) = new{_stable_typeof(value)}(value)
end

# Calls
println(Returns(0).value)
println(Returns(1).value)
println(Returns(-1).value)
println(Returns(2).value)
println(Returns(-7).value)
println(Returns(42).value)
println(Returns(typemin(Int)).value)
println(Returns(typemax(Int)).value)

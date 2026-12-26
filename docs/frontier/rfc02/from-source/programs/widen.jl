# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0327 is one program asking for widen.
# which on the original calls selected operators.jl:960.

# base/operators.jl:960
widen(x::T) where {T} = convert(widen(T), x)

# base/int.jl:918
widen(::Type{Int64}) = Int128

# Calls
println(widen(0))
println(widen(1))
println(widen(-1))
println(widen(2))
println(widen(-7))
println(widen(42))
println(widen(typemin(Int)))
println(widen(typemax(Int)))

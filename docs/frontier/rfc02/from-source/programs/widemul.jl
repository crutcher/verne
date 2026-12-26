# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0523 is one program asking for widemul.
# which on the original calls selected number.jl:327.

# base/operators.jl:960
widen(x::T) where {T} = convert(widen(T), x)

# base/int.jl:915
widen(::Type{Int8}) = Int16

# base/number.jl:327
widemul(x::Number, y::Number) = widen(x)*widen(y)

# Calls
println(widemul(Int8(-2), Int8(5)))
println(widemul(Int8(0), Int8(1)))
println(widemul(Int8(1), Int8(1)))
println(widemul(Int8(6), Int8(-4)))
println(widemul(Int8(7), Int8(3)))
println(widemul(Int8(36), Int8(24)))
println(widemul(Int8(-8), Int8(-3)))

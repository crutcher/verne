# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0515 is one program asking for signbit.
# which on the original calls selected int.jl:183.

# base/int.jl:183
signbit(x::Integer) = x < 0

# Calls
println(signbit(0))
println(signbit(1))
println(signbit(-1))
println(signbit(2))
println(signbit(-7))
println(signbit(42))
println(signbit(typemin(Int)))
println(signbit(typemax(Int)))

# #1450, layer 1: BigInt and BigFloat as types, before their values.
println(BigInt)
println(BigFloat)
println(typeof(BigInt))
println(BigInt <: Signed, " ", BigInt <: Integer, " ", BigFloat <: AbstractFloat, " ", BigFloat <: Integer)
println(Union{BigFloat, BigInt, Int64})
println(Union{BigInt, typeof(1:2), String})
println(Tuple{BigInt, BigFloat})
println(1 isa BigInt, " ", 1.0 isa BigFloat)
f(x::BigInt) = 1
f(x) = 2
println(f(3))

# `BigFloat(x)` (#1450, layer 5c): of an integer of any type, a `Bool`, a float or a `BigFloat`, its value
# at rc1's default 256 bits, rounded to nearest.
println(BigFloat(1), " ", BigFloat(-7), " ", BigFloat(0))
println(BigFloat(true), " ", BigFloat(false))
println(BigFloat(1.5), " ", BigFloat(0.1), " ", BigFloat(-0.0))
println(BigFloat(Inf), " ", BigFloat(NaN))
println(BigFloat(typemax(Int64)), " ", BigFloat(typemin(Int64)))
println(BigFloat(UInt8(200)), " ", BigFloat(Int16(-3)), " ", BigFloat(typemax(UInt128)))
m = big(typemax(Int64))
y = m * m * m * m * m
println(BigFloat(big(1) << 100))
println(BigFloat(y))
println(BigFloat(-y))
x = BigFloat(3)
println(typeof(x), " ", x == 3, " ", x == big(3.0), " ", BigFloat(x) === x)
println(BigFloat(0.1) == big(0.1), " ", BigFloat(1.5) == 1.5)
println(BigFloat((big(1) << 300) + 1) == big(1) << 300, " ", BigFloat(y) == y)

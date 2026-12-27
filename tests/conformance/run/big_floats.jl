# BigFloat values (#1450, layer 5b): `big` of a float makes one, at 256 bits; it prints as rc1's
# `string(x)`, has its type, and compares by `==` with any number, exactly.
x = big(1.5)
println(x)
println(typeof(x))
println(x isa AbstractFloat, " ", x isa Real, " ", x isa BigFloat)
println(big(0.1))
println(big(-0.0), " ", big(Inf), " ", big(-Inf), " ", big(NaN))
println(big(1e300))
println(big(5e-324))
println((x, 2))
println(string(x), " ", repr(x))
println(x == 1.5, " ", x == 3, " ", 1.5 == x, " ", x != 1.5)
println(big(3.0) == 3, " ", big(3.0) == big(3), " ", big(2.0) == UInt8(2))
println(big(0.0) == big(-0.0), " ", big(NaN) == big(NaN))
println(big(1.0) == true, " ", big(0.1) == 0.1)
println(x === x, " ", big(x) === x)
println((x,) == (1.5,))
f(y::AbstractFloat) = "float"
f(y) = "other"
println(f(x))
g(a, b) = a == b
println(g(big(2.0), 2))

# BigFloat arithmetic (#1450, layer 6): `+ - * /` at rc1's default 256 bits, rounded to nearest, and the
# comparisons, exactly. A BigInt with a float, and `/` of two integers one a BigInt, give BigFloats too.
x = big(1.5)
println(x + 1, " ", x - 2, " ", x * 2.0, " ", x / 3, " ", 1 / x, " ", -x, " ", +x)
println(x + big(2), " ", big(2) - x, " ", x * true, " ", x + UInt8(1), " ", x + Int128(1))
println(typeof(x + 1), " ", typeof(1.0 * x))
println(x < 2, " ", x <= 1.5, " ", x > big(1), " ", x >= 2.0, " ", 1 < x, " ", big(1) >= x)
println(big(NaN) < x, " ", x < big(NaN), " ", big(NaN) >= big(NaN))
println(x / 0, " ", -x / 0, " ", big(0.0) / 0, " ", x - x)
println(big(0.1) + big(0.2), " ", big(0.1) + big(0.2) == big(0.3))
y = big(3)
println(y + 0.5, " ", 0.5 - y, " ", y * 1.5, " ", y / 2.0, " ", 2.0 / y)
println(y / 2, " ", 1 / y, " ", big(1) / big(3), " ", y / big(0))
m = big(typemax(Int64))
z = m * m * m * m * m
println(z + 1.0 == z, " ", BigFloat(z) / z, " ", z / BigFloat(z))
s = big(1.0)
for i in 1:10
    global s = s / 3 + 1
end
println(s)
println((x + 1) * (x - 1) == x * x - 1)
f(a, b) = a + b
println(f(x, 1), " ", f(2, x))

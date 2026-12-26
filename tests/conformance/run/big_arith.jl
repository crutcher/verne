# BigInt arithmetic (#1450, layer 3): big() and BigInt(), + - * with promotion from every integer type
# and Bool, unary - + ~, the divisions, & | xor, the shifts, and comparisons, exact with floats.
x = 170141183460469231731687303715884105728
y = -1234567890123456789012345678901234567890
w = -123456789012345678901234567890  # an Int128
println(x + 1, " ", typeof(x + 1))
println(x - x, " ", x * y)
println(-x, " ", +y, " ", ~y, " ", -(-y))
println(x + true, " ", typeof(true + x), " ", Int8(-3) * x, " ", UInt8(200) - y)
println(x + Int128(1), " ", x - UInt128(1), " ", typeof(UInt128(1) + x))
println(1 + 2 + x, " ", x + 1 + 2, " ", 2 * 3 * y)
b = big(5)
println(b, " ", typeof(b), " ", big(true), " ", big(Int8(-7)), " ", big(typemax(UInt128)))
println(BigInt(3), " ", BigInt(2.0), " ", BigInt(-1.0e20), " ", typeof(BigInt(false)))
println(big(b), " ", BigInt(x) == x)
println(div(x, 7), " ", rem(x, 7), " ", mod(y, 7), " ", fld(y, 7), " ", cld(y, 7))
println(y ÷ 1000, " ", y % 1000, " ", div(-7, big(2)), " ", mod(big(-7), -2))
println(x & 0xff, " ", y | 1, " ", xor(y, x), " ", x & y)
println(b << 3, " ", b >> 1, " ", y >> 64, " ", y >>> 200, " ", y >>> 64, " ", b << -1, " ", b >> -2)
println(w * x, " ", w + big(0), " ", typeof(w), " ", x << w, " ", y >> (x * x), " ", -x >> x)
println(b << UInt8(2), " ", b << true, " ", big(1) << 200, " ", (-b) >> 1)
println(x < y, " ", x > y, " ", y <= y, " ", x >= 1, " ", 1 < x, " ", Int8(3) > b)
println(x < 1.7014118346046923e38, " ", x <= 1.7014118346046923e38, " ", b < 5.5, " ", 4.5 < b)
println(b > NaN, " ", b < NaN, " ", NaN <= b, " ", b < Inf, " ", -Inf < y)
println(b == 5, " ", b != 6, " ", (b + 1) * (b - 1) == 24)
f(n) = n < 2 ? big(1) : n * f(n - 1)
println(f(30))
s = big(0)
for i in 1:40
    global s = s * 3 + i
end
println(s)
println(div(b, 0))

# BigInt values (#1450): literals past Int128 and past 128 bits, printed and shown in decimal, their
# type, ==, and tuples of them.
x = 170141183460469231731687303715884105728
println(x)
println(typeof(x))
y = -170141183460469231731687303715884105729
println(y)
println(0x000000000000000000000000000000001)
println(typeof(0x000000000000000000000000000000001))
println(0o7777777777777777777777777777777777777777777)
z = 123456789012345678901234567890123456789012345678901234567890
println(z)
println(z == 123456789012345678901234567890123456789012345678901234567890)
println(z != x, " ", x != x)
println(0x000000000000000000000000000000001 == 1, " ", 1 == 0x000000000000000000000000000000001)
println(0x000000000000000000000000000000001 == 1.0, " ", 0x000000000000000000000000000000001 == true)
println(0x000000000000000000000000000000002 == 0x02, " ", 0x000000000000000000000000000000002 == Int8(2))
println(x == 1.7014118346046923e38, " ", z == 1.0, " ", z == NaN, " ", z == "z")
println(y == -170141183460469231731687303715884105728)
println(x isa Integer, " ", x isa Signed, " ", x isa Real, " ", x isa Int)
println((x, 1))
println(string(x), " ", repr(y))
t = (x, y)
println(t[1], " ", length(t), " ", first(t), " ", last(t))
a, b = t
println(a, " ", b)
println(t == (x, y), " ", (x, 1) == (1, x))
println(x === 1, " ", 1 === x, " ", x !== 2)
f(n::Integer) = "integer"
f(n) = "other"
println(f(x))
g(n::BigInt) = n
println(g(z))
for v in (x, 2)
    println(v)
end
print(x, "\n")

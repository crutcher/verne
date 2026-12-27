# A keyword call of a builtin whose Base function takes keywords (#2559): rc1's `string(n; base, pad)`,
# run on `Core.kwcall`'s NamedTuple, read by name (#2046).
println(1)
println(string(3, base = 2))
println(string(-5, base = 2, pad = 8))
println(string(255; base = 16))
println(string(255; pad = 5, base = 16))
println(string(-3; base = -2))
println(string(3, base = -2))
println(string(-9223372036854775807 - 1, base = 62))
println(repr(string(0, pad = 0)))
println(string(7, pad = 3))
println(string(7, pad = -4))
k = 36
println(string(35, base = k))
println(string(61; base = 62))

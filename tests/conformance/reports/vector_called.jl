# A call of a vector: rc1's `MethodError` with its hint for arrays (#2060).
v = Any[1, 2]
println(length(v))
v(2)

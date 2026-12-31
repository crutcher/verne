# Below 2^-11 the function reads in front of its table. Its callers only give it numbers above 2^20.
f(x) = Base.Math.paynehanek(x)[2].hi
println(f(0x1p-11) ≈ 0x1p-11, " ", f(0x1p-12) ≈ 0x1p-12)
println(f(0x1p-12))

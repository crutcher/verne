# `BigFloat(x, precision = p)` and `BigInt(nbits = n)` take keywords in rc1 (#1450, #2046): a keyword call of a
# builtin whose Base function takes keywords is refused, not answered with a `MethodError`.
# Lifted by: #2046
println(BigFloat(1.5))
println(BigFloat(12.12, precision = 100))

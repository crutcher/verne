# A BigInt with a float (#1450): `big(1) + 0.5` and `big(1) / 2` are BigFloats, which aren't values
# until BigFloat comes (#1450's layers 4 and 5).
# Lifted by: #1450
x = big(3)
println(x < 3.5)
println(x + 0.5)

# A BigInt with a float (#1450): `big(1) + 0.5` and `big(1) / 2` give BigFloats, whose arithmetic waits
# for #1450's layer 6.
# Lifted by: #1450
x = big(3)
println(x < 3.5)
println(x + 0.5)

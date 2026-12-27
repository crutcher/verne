# A BigInt's division by a float (#1450): `rem(big(7), 2.5)` gives a BigFloat by layer 8; `+ - * /` of a
# BigInt and a float are answered (layer 6).
# Lifted by: #1450
x = big(7)
println(x / 2.5)
println(rem(x, 2.5))

# The divisions of a BigFloat (#1450): `div`, `rem`, `mod`, `fld` and `cld` of one, and `^`, wait for
# layer 8; `+ - * /` and the comparisons are answered (layer 6).
# Lifted by: #1450
x = big(7.5)
println(x / 2)
println(div(x, 2))

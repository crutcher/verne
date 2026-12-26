# BigFloat arithmetic (#1450): `big(1.5) + 1` waits for layer 6, which gives the process a precision
# and a rounding mode.
# Lifted by: #1450
x = big(1.5)
println(x)
println(x + 1)

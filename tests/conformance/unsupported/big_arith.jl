# Arithmetic on a `BigInt` (#1450): a literal past Int128 prints, but `+` of it is refused until the
# operations on `BigInt`s come.
# Lifted by: #1450
x = 170141183460469231731687303715884105728
println(x)
println(x + 1)

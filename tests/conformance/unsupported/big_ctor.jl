# `BigInt()` with no argument is 0 in rc1, by a method that takes keywords (`nbits`); Verne refuses `big`
# and `BigInt` of anything but one number (#1450).
# Lifted by: #1450
println(BigInt(7))
println(BigInt())

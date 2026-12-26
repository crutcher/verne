# `===` of two `BigInt`s (#1450): each is a mutable object, `x === x` but not two equal literals, and
# Verne's values don't carry that identity yet.
# Lifted by: #1450
x = 170141183460469231731687303715884105728
println(x == x)
println(x === x)

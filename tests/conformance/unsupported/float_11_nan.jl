# Zero divided by zero produces a NaN32 that compares unequal to itself.
# Also needs Float32 division and equality.
# Lifted by: #1596
x = 0f0 / 0f0
println(repr(x), " ", x == x)

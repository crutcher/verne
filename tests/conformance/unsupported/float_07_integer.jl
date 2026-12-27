# Adding an Int to a Float32 at 2^24 loses the unit in Float32.
# Also needs mixed addition with Int.
# Lifted by: #1596
println(repr(16777216f0 + 1))

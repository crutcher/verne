# Adding a Float64 to a Float32 at 2^24 keeps the unit in Float64.
# Also needs mixed addition with Float64.
# Lifted by: #1596
println(repr(16777216f0 + 1.0))

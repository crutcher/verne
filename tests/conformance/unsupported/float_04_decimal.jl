# A decimal just above halfway rounds up directly and down via Float64.
# Also needs Float64 to Float32 conversion under #1596.
# Lifted by: #1523
println(repr(1.0000000596046448f0))
println(repr(Float32(1.0000000596046448)))

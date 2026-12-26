# Underflow to zero in Float16 preserves a negative sign.
# Also needs Float16 conversion and printing.
# Lifted by: #1596
println(repr(Float16(-1.0e-9)))

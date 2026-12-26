# Adding two Float16 values rounds the sum back to Float16 at 2^11.
# Also needs Float16 conversion, addition and printing.
# Lifted by: #1596
println(repr(Float16(2048.0) + Float16(1.0)))

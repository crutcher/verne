# Rounding directly to Float16 can differ from going through Float32.
# Also needs Float16 conversion.
# Lifted by: #1596
x = 1.0004882812500002
println(Float64(Float16(x)))
println(Float64(Float16(Float32(x))))

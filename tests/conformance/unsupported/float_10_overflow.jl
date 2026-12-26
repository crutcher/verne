# Narrowing a large finite Float64 overflows to Inf32.
# Lifted by: #1596
println(repr(Float32(1.0e40)))

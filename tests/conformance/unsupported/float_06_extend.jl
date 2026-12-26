# Widening one tenth keeps the exact value of the Float32 literal.
# Lifted by: #1596
println(Core.Intrinsics.fpext(Float64, 0.1f0))

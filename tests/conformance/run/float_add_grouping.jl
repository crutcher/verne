# Each sum of two Float64s is rounded by itself, a tie to the even one, so the grouping decides the last bit
# (manual, Integers and Floating-Point Numbers, "Rounding modes").
half_ulp = 0x1p-53
separate = (1.0 + half_ulp) + half_ulp
grouped = 1.0 + (half_ulp + half_ulp)

println(separate == 1.0)
println(Core.Intrinsics.bitcast(Int64, grouped) - Core.Intrinsics.bitcast(Int64, separate))

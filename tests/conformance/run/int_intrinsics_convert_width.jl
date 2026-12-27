# A cast whose widths don't fit (#2733, layer 3): rc1's `ErrorException` from its C, which compiled code
# also calls for it.
println(Core.Intrinsics.sext_int(Int16, Int8(-1)))
Core.Intrinsics.trunc_int(Int64, 1)

# `bitcast` to a type of another size (#2733, layer 3): rc1's `ErrorException`.
println(Core.Intrinsics.bitcast(Int32, 'a'))
Core.Intrinsics.bitcast(UInt16, true)

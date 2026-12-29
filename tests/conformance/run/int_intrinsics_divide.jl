# `checked_sdiv_int` of `typemin` by -1 throws `DivideError`, as a division by zero does (#2733, layer 2).
println(Core.Intrinsics.checked_sdiv_int(Int8(7), Int8(2)))
println(Core.Intrinsics.checked_sdiv_int(typemin(Int8), Int8(-1)))

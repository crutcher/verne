# An integer intrinsic of two integer types (#2733): rc1's `ErrorException`, as its C (and compiled code,
# which calls C for it) gives it.
println(Core.Intrinsics.add_int(1, 2))
Core.Intrinsics.add_int(1, Int8(2))

# A number's BoundsError shows every index as it was given, each by its own type (#3605).
println(5[true, 0x0001, Int8(1)])
println(5[true, 0x0002, Int8(-1), big(1)])

# Several indices of a range are converted to Int64 before the check, and its BoundsError shows them so (#3605).
println((1:2)[0x01, 0x01])
println((1:2)[0x03, 0x01])

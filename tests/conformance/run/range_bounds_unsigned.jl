# A BoundsError shows an index as it was given, an unsigned one in hexadecimal (#3605; Julia's test/ranges.jl:1972).
println((-100:100)[0x65])
println((-100:100)[typemax(UInt)])

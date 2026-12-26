# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0260 is one program asking for oftype.
# which on the original calls selected essentials.jl:718.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# Calls
println(oftype(1, 0.0))
println(oftype(2, -1.0))
println(oftype(0, 42.0))
println(oftype(0.0, 0))
println(oftype(-1.0, 2))
println(oftype(1.0, -2))

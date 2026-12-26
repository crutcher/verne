# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0259 is one program asking for Base.tail.
# which on the original calls selected essentials.jl:541.

# base/essentials.jl:523
argtail(_, rest...) = rest

# base/essentials.jl:541
tail(x::Tuple) = argtail(x...)

# Calls
println(tail((1,2,3)))
println(tail((0,0,0)))
println(tail((-1,0,1)))
println(tail((9,3,2)))
println(tail((3,3,-1)))

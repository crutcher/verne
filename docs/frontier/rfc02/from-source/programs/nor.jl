# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0178 is one program asking for nor.
# which on the original calls selected bool.jl:121.

# base/bool.jl:121
nor(x...) = ~(|)(x...)

# Calls
println(nor(true, true))
println(nor(true, false))
println(nor(false, true))
println(nor(false, false))
println(nor(1 == 2, 2 == 2))

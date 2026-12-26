# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0177 is one program asking for nand.
# which on the original calls selected bool.jl:83.

# base/bool.jl:83
nand(x...) = ~(&)(x...)

# Calls
println(nand(true, true))
println(nand(true, false))
println(nand(false, true))
println(nand(false, false))
println(nand(1 == 2, 2 == 2))

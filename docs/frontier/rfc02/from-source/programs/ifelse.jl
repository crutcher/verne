# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0265 is one program asking for ifelse.
# which on the original calls selected essentials.jl:894.

# base/essentials.jl:894
ifelse(condition::Bool, x, y) = Core.ifelse(condition, x, y)

# Calls
println(ifelse(true, 0, 1))
println(ifelse(false, 0, 1))
println(ifelse(true, -1, 0))
println(ifelse(false, 1, -1))
println(ifelse(true, 2, 2))

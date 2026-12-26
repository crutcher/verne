# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0481 is one program asking for ismissing.
# which on the original calls selected essentials.jl:1549.

# base/essentials.jl:1531
struct Missing end

# base/essentials.jl:1540
const missing = Missing()

# base/essentials.jl:1549
ismissing(x) = x === missing

# Calls
println(ismissing(0))
println(ismissing(1))
println(ismissing(-1))
println(ismissing(2))
println(ismissing(-7))
println(ismissing(42))
println(ismissing(typemin(Int)))
println(ismissing(typemax(Int)))

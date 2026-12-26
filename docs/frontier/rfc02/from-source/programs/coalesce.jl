# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0480 is one program asking for coalesce.
# which on the original calls selected missing.jl:422.

# base/missing.jl:422
coalesce(x::Any, y...) = x

# Calls
println(coalesce(nothing, 1))
println(coalesce(nothing, 2))
println(coalesce(nothing, 0))
println(coalesce(nothing, -1))
println(coalesce(nothing, 10))

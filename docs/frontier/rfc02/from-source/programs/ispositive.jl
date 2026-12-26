# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0516 is one program asking for ispositive.
# which on the original calls selected number.jl:165.

# base/number.jl:165
ispositive(x::Real) = x > 0

# Calls
println(ispositive(0.0))
println(ispositive(-0.0))
println(ispositive(1.0))
println(ispositive(-1.0))
println(ispositive(0.5))
println(ispositive(-3.25))
println(ispositive(1.0e20))
println(ispositive(Inf))
println(ispositive(-Inf))
println(ispositive(NaN))

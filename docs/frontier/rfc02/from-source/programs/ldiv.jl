# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0545 is one program asking for \.
# which on the original calls selected operators.jl:694.

# base/number.jl:273
conj(x::Real) = x

# base/number.jl:275
adjoint(x::Number) = conj(x)

# base/operators.jl:694
\(x,y) = adjoint(adjoint(y)/adjoint(x))

# Calls
println(\(-2, 5))
println(\(0, 1))
println(\(1, 1))
println(\(6, -4))
println(\(7, 3))
println(\(36, 24))
println(\(-8, -3))

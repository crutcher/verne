# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0564 is one program asking for ∉.
# which on the original calls selected operators.jl:1462.

# base/range.jl:1502
in(x::Integer, r::AbstractUnitRange{<:Integer}) = (first(r) <= x) & (x <= last(r))

# base/operators.jl:1461
const ∈ = in

# base/operators.jl:1462
∉(x, itr) = !∈(x, itr)

# Calls
println(∉(0, 1:0))
println(∉(1, 1:1))
println(∉(2, -2:2))
println(∉(3, 0:5))
println(∉(4, 4:9))
println(∉(5, -5:-2))

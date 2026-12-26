# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0323 is one program asking for extrema.
# which on the original calls selected range.jl:929.

# base/range.jl:720
isempty(r::AbstractUnitRange) = first(r) > last(r)

# base/range.jl:890-891
minimum(r::AbstractUnitRange) = isempty(r) ? throw(ArgumentError("range must be non-empty")) : first(r)
maximum(r::AbstractUnitRange) = isempty(r) ? throw(ArgumentError("range must be non-empty")) : last(r)

# base/range.jl:929
extrema(r::AbstractRange) = (minimum(r), maximum(r))

# Calls
println(extrema(1:1))
println(extrema(-2:2))
println(extrema(0:5))
println(extrema(4:9))
println(extrema(-5:-2))

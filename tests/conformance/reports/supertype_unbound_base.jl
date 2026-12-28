# A Base type name's unbound parameters, qualified as jl_static_show writes it (#3249).
println(1)
mutable struct R <: AbstractRange
end

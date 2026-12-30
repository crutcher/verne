# #3352: a field argument that is neither an Int64 nor a Symbol is Core's TypeError.
struct P; a; b::Int; end
mutable struct M; a; b::Int; end
p = P(1, 2)
getfield(p, 1.0)

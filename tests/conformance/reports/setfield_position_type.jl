# #3352: setfield! with a field argument that is neither an Int64 nor a Symbol is Core's TypeError.
struct P; a; b::Int; end
mutable struct M; a; b::Int; end
m = M(3, 4)
setfield!(m, 2.0, 5)

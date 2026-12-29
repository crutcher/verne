# #2628: a tuple's field argument that is neither an Int64 nor a Symbol is Core's TypeError.
struct P; a; b::Int; end
mutable struct M; a; b::Int; end
t = (1, 2)
getfield(t, Int8(1))

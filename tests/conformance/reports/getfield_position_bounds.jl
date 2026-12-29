# #3352: a position past the fields is rc2's BoundsError, which names the type.
struct P; a; b::Int; end
mutable struct M; a; b::Int; end
p = P(1, 2)
getfield(p, 3)

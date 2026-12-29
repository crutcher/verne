# #3352: a negative position is a BoundsError too, the index shown signed.
struct P; a; b::Int; end
mutable struct M; a; b::Int; end
m = M(3, 4)
getfield(m, -1)

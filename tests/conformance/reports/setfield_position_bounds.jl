# #3352: setfield! at a position outside the fields is a BoundsError.
struct P; a; b::Int; end
mutable struct M; a; b::Int; end
m = M(3, 4)
setfield!(m, 0, 5)

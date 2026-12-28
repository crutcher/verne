# #3352: a struct declared in a module is named with its module in the BoundsError.
struct P; a; b::Int; end
mutable struct M; a; b::Int; end
module A; struct S; x; end; end
getfield(A.S(1), 2)

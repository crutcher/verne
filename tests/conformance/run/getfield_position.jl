# #3352: getfield and setfield! by position on a struct's instance, an immutable one's from its fields and
# a mutable one's from its cell, with rc2's BoundsError outside the fields; #2628: a field argument that is
# neither an Int64 nor a Symbol is Core's TypeError.
struct P; a; b::Int; end
mutable struct M; a; b::Int; end
module A; struct S; x; end; mutable struct T; x; end; end
p = P(1, 2); m = M(3, 4)
println(getfield(p, 1), " ", getfield(p, 2), " ", getfield(m, 1), " ", getfield(m, 2))
println(setfield!(m, 2, 5), " ", m.b, " ", getfield(m, 2))
f(x, i) = getfield(x, i)
println(f(p, 2), " ", f(m, 1), " ", f(A.S(:s), 1), " ", f(A.T("t"), 1))
q = QuoteNode(7)
println(getfield(q, 1), " ", getfield(LineNumberNode(3), 1), " ", getfield(LineNumberNode(3), 2))
println(isdefined(p, 2), " ", isdefined(p, 3), " ", isdefined(m, 0))

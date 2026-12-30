# A method of a function Base exports that Verne holds no value for (#3247): `import Base: copy, copy!`, then a
# method on the program's own types, makes Base's function; a call that dispatch gives that method runs it.
# Random's DSFMT.jl defines its `copy!` and `copy` so.
import Base: copy, copy!
struct P
    x::Int
end
mutable struct Q
    x::Int
end
copy(p::P) = P(p.x + 1)
copy!(a::Q, b::Q) = (a.x = b.x; a)
println(copy(P(1)).x)
q = Q(0)
r = copy!(q, Q(5))
println(q.x, " ", r === q)
println(copy)
println(typeof(copy!))
println(copy === Base.copy)

# A method of a function a program's method made Base's (#3247, layer 2), with a concrete leaf of Base's beside
# the program's own type: `hash(s::P, h::UInt)`, as Random's DSFMT.jl defines it. A call it applies to has a
# `UInt` there, of that very type, so the method is more specific than each of rc1's that applies, and runs.
import Base: copy, hash
struct P
    x::Int
end
copy(p::P) = P(p.x + 1)
println(copy(P(1)).x)
hash(p::P, h::UInt) = h + UInt(p.x)
println(Int(hash(P(3), UInt(4))))
hash(a::P, b::P, n::Int) = a.x * b.x + n
println(hash(P(2), P(5), 1))

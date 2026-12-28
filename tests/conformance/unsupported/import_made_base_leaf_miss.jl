# A call of a function a program's method made Base's (#3247, layer 2) that no method of the program's takes:
# `hash(p)`. rc1's `hash(data::Any) = hash(data, HASH_SEED)` calls the program's `hash(p::P, h::UInt)`, a method Verne
# doesn't hold, so the call is refused (R1573), not a `MethodError`.
# Lifted by: #2065
import Base: hash
struct P
    x::Int
end
hash(p::P, h::UInt) = h + UInt(p.x)
println(Int(hash(P(3), UInt(4))))
println(hash(P(3)) >= UInt(3))

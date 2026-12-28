# A method of a function a program's method would make Base's (#3247), with one of Base's types beside the
# program's: rc1's Base code may call it (`hash(s, h::UInt)` from a `Dict`), so its definition is refused
# (R1570) until the calls that reach it are Base's own.
# Lifted by: #3247
import Base: copy, hash
struct P
    x::Int
end
copy(p::P) = P(p.x + 1)
println(copy(P(1)).x)
hash(p::P, h::UInt) = hash(p.x, h)
println("unreached")

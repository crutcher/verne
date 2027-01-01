# A method of a function a program's method makes Base's (#3247), with one of Base's types beside the program's.
import Base: copy, hash
struct P
    x::Int
end
copy(p::P) = P(p.x + 1)
println(copy(P(1)).x)
hash(p::P, h::UInt) = hash(p.x, h)
println("unreached")

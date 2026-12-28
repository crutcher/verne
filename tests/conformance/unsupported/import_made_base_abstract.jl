# A method of a function a program's method would make Base's (#3247), with one of Base's abstract types beside
# the program's own: `hash(p::P, h::Integer)`. It needn't be more specific than rc1's methods that apply: on
# `(P, UInt)` it and rc1's `hash(@nospecialize(data), h::UInt)` are ambiguous. So its definition is refused (R1570)
# until Base's methods of `hash` are Verne's.
# Lifted by: #2065
import Base: hash
struct P
    x::Int
end
println(1)
hash(p::P, h::Integer) = 7
println("unreached")

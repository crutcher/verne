# A program's methods of Base functions the prelude holds only some of rc2's methods of (#3031): where none
# of the methods it lacks takes the arguments, the call runs as rc2 runs it. Its own type under `Any`, a
# tuple for `tail`, a named tuple's field.
import Base: tail, getproperty, ==, isless
struct P
    x::Int
end
tail(p::P) = p.x + 1
getproperty(p::P, s::Symbol) = s === :twice ? 2 * getfield(p, :x) : getfield(p, s)
==(a::P, b::P) = a.x == b.x
println(tail((1, 2, 3)))
println(tail(P(4)))
println(P(3).twice, " ", P(3).x)
println(P(1) == P(1), " ", P(1) == P(2))
println((a = 1, b = 2).b)
a, b = (5, 6)
println(a + b)

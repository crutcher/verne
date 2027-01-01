# A constant that holds a union with a program's own type: Julia prints `U` here, and wherever else it
# writes that union.
# Lifted by: #1237
struct P end
const U = Union{P,Nothing}
println(Union{Nothing,P})

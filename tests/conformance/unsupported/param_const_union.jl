# A constant that holds a union with an instance of a program's type: Julia prints `U` here, and wherever
# else it writes that union.
# Lifted by: #1237
struct P{T} end
const U = Union{P{Int},Nothing}
println(Union{Nothing,P{Int}})

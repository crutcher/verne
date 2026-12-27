# A variable on the left of `<:` (#1236, test/core.jl:175): rc1's `TypeError` names it, before the right
# one is looked at.
println(TypeVar(:T, Int) isa TypeVar)
TypeVar(:T) <: 1

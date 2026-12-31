# docs/rules/types.md (#3071): A union can cover a tuple type by taking the empty tuple in one arm and the rest in another.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2611
A = Tuple{Vararg{Int}}
B = Tuple{Int,Vararg{Integer}}
println(A <: Union{Tuple{},B})

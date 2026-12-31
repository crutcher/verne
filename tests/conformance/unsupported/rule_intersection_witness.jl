# docs/rules/types.md (#3071): A value that belongs to two types also belongs to their intersection.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2611
A = Tuple{Real,Vararg{Union{String,T}}} where T<:Real
B = Tuple{S,Vararg{Union{String,S}}} where S
X = Tuple{Int,Int,String}
println((X <: A, X <: B, X <: typeintersect(A, Union{Nothing,B})))

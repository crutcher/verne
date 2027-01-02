U(n) = Union{(Val{i} for i in 1:n)..., DataType, UnionAll}
println((Type{Int} <: U(30), U(30) <: U(31)))
println(Type{Int} <: U(31))

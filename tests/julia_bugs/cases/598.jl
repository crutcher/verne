A = Tuple{Type{Int}}
B = Tuple{Union{DataType, UnionAll}}
C = Union{Tuple{DataType}, Tuple{UnionAll}}
println((A <: B, B <: C))
println(A <: C)

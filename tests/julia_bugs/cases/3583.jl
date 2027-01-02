using LinearAlgebra
A = ones(2, 2)
i = typemin(Int8)
println(isassigned(A, i, 1))
println(isassigned(LowerTriangular(A), i, 1))

using LinearAlgebra
A = SymTridiagonal([1.0, 2.0], [0.0])
println(eigvals(Matrix(A); permute=false, scale=false) == [1, 2])
println(eigvals(A; permute=false, scale=false) == [1, 2])

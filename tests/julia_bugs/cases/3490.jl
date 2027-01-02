using LinearAlgebra
D = Diagonal([1, 2])
A = Real[1 2; 3 4]
println(Matrix(D) .* A == [1 0; 0 8])
println(D .* A == [1 0; 0 8])

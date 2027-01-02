using LinearAlgebra
A = UpperTriangular([1 2; 3 4])
println(eigmax(Matrix(A)) == 4)
println(eigmax(A) == 4)

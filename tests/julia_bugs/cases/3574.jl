using LinearAlgebra
B = Bidiagonal(zeros(Int, 128), fill(7, 127), :L)
println(B[128, 127])
println(B[128, Int8(127)])

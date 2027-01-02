using LinearAlgebra
H = Hermitian([1+2im 3im; 0 4+5im])
println(H[1, 1])
println(triu(H)[1, 1])

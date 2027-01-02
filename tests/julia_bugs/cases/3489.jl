using LinearAlgebra
a, b = UInt8[10], UInt8[100]
println(only(reshape(a, 1, 1) \ b) == 10)
println((a \ b) == 10)

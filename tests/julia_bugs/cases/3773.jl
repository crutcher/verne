using LinearAlgebra
xs = [1, 2, 3]
println(norm(xs, 1) == 6)
println(norm(Iterators.Stateful(xs), 1) == 6)

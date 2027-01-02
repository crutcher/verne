i = CartesianIndex(1,3)
println(isassigned(fill(true, 2, 2, 2), i))
println(isassigned(trues(2, 2, 2), i))

using Statistics
v = [zeros(2048); 1]
println(quantile(v, 1.0) == 1)
println(quantile(v, Float16(1)) == 1)

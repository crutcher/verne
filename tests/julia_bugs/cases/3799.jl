using Statistics
A = [missing 2; 3 5]
println(isequal(mean(A[:, 1]), missing))
println(isequal(mean(A; dims=1), [missing 3.5]))

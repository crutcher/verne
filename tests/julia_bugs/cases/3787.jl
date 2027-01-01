using Statistics
println(median([1, 2, 3]; dims=1) == [2])
println(median(1:3; dims=1) == [2])

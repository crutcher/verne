x = Int64(2)^53 + 1
r = LinRange{Int64}(x, x + 4, 3)
offsets(v) = (first(v) - x, last(v) - x)
println(offsets(r))
println(offsets(collect(r)))

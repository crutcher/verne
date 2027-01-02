# `Tuple{Int64}(x)` converts `x` with Base's text.
g(T, x) = T(x)
println(g(Tuple{Int64}, (1,)))

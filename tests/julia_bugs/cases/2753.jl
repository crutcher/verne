L = Tuple{A,Union{Int,A}} where A
f(v::Vector{Tuple{A,A}}) where A = 1
f(v::Vector) = 2
println((("a", 1) isa L, (1, "a") isa L))
println(f(L[("a", 1)]))

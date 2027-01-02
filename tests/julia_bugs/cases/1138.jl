L = Tuple{Tuple{Int,Vararg{Int,N}}, Tuple{Vararg{Int,N}}} where N
R = Tuple{Tuple{Vararg{Int,M}}, Tuple{Vararg{Int,M}}} where M
v = ((1,), ())
println((v isa L, v isa R))
println(L <: R)

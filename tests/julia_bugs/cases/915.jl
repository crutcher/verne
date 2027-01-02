A = Tuple{Ref{W} where W>:Real, Int}
B{S} = Tuple{Ref{W} where W>:S, S}
println(A <: B{Int})
println(A <: (B{S} where S<:Union{Int,String}))

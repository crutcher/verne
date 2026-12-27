h(x::Union{T,S}, y::T) where {S,T} = S
g(x::Union{T,S}, y::T) where {T,S} = S
println(h(1, true))
println(try g(1, true) catch e; typeof(e) end)
println(which(h, (Int, Bool)).sig == which(g, (Int, Bool)).sig)
println(typeintersect(Tuple{typeof(g),Int,Bool}, which(g,(Int,Bool)).sig), " ", ccall(:jl_type_intersection_with_env, Any, (Any, Any), Tuple{typeof(g),Int,Bool}, which(g,(Int,Bool)).sig)[2])

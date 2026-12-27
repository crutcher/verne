# An unused invariant arm still excludes a diagonal.
join_types(x::Union{T,Type{T}}, y::T) where T = T
println(join_types(1,true))
println(join_types(Int,1))

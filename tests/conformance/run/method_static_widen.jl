# Two lookup singletons widen to the same DataType before the diagonal.
widened(x::Union{T,Q}, y::Union{Q,S}, z::T) where {S,Q,T} = T
println(widened(Int,1,Bool))
println(widened(Int,1,Int))

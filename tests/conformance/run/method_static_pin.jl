# A pin can supply a non-leaf, including Any.
pinned(x::Type{T}, y::T) where T = T
println(pinned(Any,1))
println(pinned(Union{Int,Bool},true))

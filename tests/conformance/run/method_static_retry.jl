# S is undefined after the failed diagonal. The outer T is still readable.
outer(x::Union{T,S}, y::T) where {T,S} = T
println(outer(1,true))
# A bare bound keeps the diagonal when T occurs twice in the body.
repeat_bound(x::S,y::T,z::T) where {T,S<:T} = (S,T)
println(repeat_bound(1,2,3))

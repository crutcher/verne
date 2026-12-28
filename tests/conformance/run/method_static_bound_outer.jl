# ADR 0001 case 0011, #3053. An explicit pin to bottom fixes S in both orders.
upper_pin(x::Type{S}, y::T) where {T,S<:T} = (S,T)
println(upper_pin(Union{},1))

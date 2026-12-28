# ADR 0001 case 0011, #3053. An explicit pin to bottom fixes S in both orders.
lower_pin(x::Type{S}, y::T) where {S,T>:S} = (S,T)
println(lower_pin(Union{},1))

# The same S <: T bound in both orders (case 0011, #3053).
# Verne prints the same pair twice. Julia loses T on the second call.
upper(x::S, y::T) where {T,S<:T} = (S,T)
lower(x::S, y::T) where {S,T>:S} = (S,T)
println(upper(1, true))
println(lower(1, true))

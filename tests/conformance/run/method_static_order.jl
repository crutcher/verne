# A failed choice for T cannot decide S (ADR 0001 case 0011, #3053).
# Verne prints Int64 twice. Julia 1.14.0-rc1 throws at the second read.
early(x::Union{T,S}, y::T) where {S,T} = S
late(x::Union{T,S}, y::T) where {T,S} = S
println(early(1, true))
println(late(1, true))

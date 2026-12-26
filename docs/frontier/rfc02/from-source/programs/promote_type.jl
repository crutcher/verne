# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0586 is one program asking for promote_type.
# which on the original calls selected promotion.jl:332, promotion.jl:336.

# base/promotion.jl:355
promote_rule(::Type, ::Type) = Bottom

# base/promotion.jl:363
promote_result(::Type,::Type,::Type{T},::Type{S}) where {T,S} = (@inline; promote_type(T,S))

# base/bool.jl:6
promote_rule(::Type{Bool}, ::Type{T}) where {T<:Number} = T

# base/essentials.jl:7
const Bottom = Union{}

# base/promotion.jl:332-334
promote_type(::Type{T}, ::Type{T}) where {T} = T
promote_type(::Type{T}, ::Type{Bottom}) where {T} = T
promote_type(::Type{Bottom}, ::Type{T}) where {T} = T

# base/promotion.jl:336-344
function promote_type(::Type{T}, ::Type{S}) where {T,S}
    @inline
    # Try promote_rule in both orders. Typically only one is defined,
    # and there is a fallback returning Bottom below, so the common case is
    #   promote_type(T, S) =>
    #   promote_result(T, S, result, Bottom) =>
    #   typejoin(result, Bottom) => result
    promote_result(T, S, promote_rule(T,S), promote_rule(S,T))
end

# Calls
println(promote_type(Int, Int))
println(promote_type(Bool, Int))
println(promote_type(Int, Bool))
println(promote_type(Bool, Float64))
println(promote_type(Bool, Bool))
println(promote_type(Float64, Float64))

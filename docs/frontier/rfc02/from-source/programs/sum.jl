# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0426 is one program asking for sum.
# which on the original calls selected range.jl:1481.

# base/number.jl:22
isinteger(x::Integer) = true

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/int.jl:181
iseven(n::Real) = isinteger(n) && iszero(rem(Integer(n), 2))

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:431
oneunit(::Type{T}) where {T} = T(one(T))

# base/number.jl:364
zero(::Type{T}) where {T<:Number} = convert(T,0)

# base/range.jl:745
step(r::AbstractUnitRange{T}) where {T} = oneunit(T) - zero(T)

# base/range.jl:1481-1486
function sum(r::AbstractRange{<:Real})
    l = length(r)
    # note that a little care is required to avoid overflow in l*(l-1)/2
    return l * first(r) + (iseven(l) ? (step(r) * (l-1)) * (l>>1)
                                     : (step(r) * l) * ((l-1)>>1))
end

# Calls
println(sum(1:0))
println(sum(1:1))
println(sum(-2:2))
println(sum(0:5))
println(sum(4:9))
println(sum(-5:-2))

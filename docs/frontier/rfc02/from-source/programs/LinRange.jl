# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0594 is one program asking for LinRange.
# which on the original calls selected range.jl:629.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# base/number.jl:430
oneunit(x::T) where {T} = T(one(x))

# base/number.jl:431
oneunit(::Type{T}) where {T} = T(one(T))

# base/promotion.jl:332
promote_type(::Type{T}, ::Type{T}) where {T} = T

# base/range.jl:600-619
struct LinRange{T,L<:Integer} <: AbstractRange{T}
    start::T
    stop::T
    len::L
    lendiv::L

    function LinRange{T,L}(start::T, stop::T, len::L) where {T,L<:Integer}
        len >= 0 || throw(ArgumentError("range($start, stop=$stop, length=$len): negative length"))
        onelen = oneunit(typeof(len))
        if len == onelen
            start == stop || throw(ArgumentError("range($start, stop=$stop, length=$len): endpoints differ"))
            return new(start, stop, len, len)
        end
        lendiv = max(len - onelen, onelen)
        if T <: Integer && !iszero(mod(stop-start, lendiv))
            throw(ArgumentError("LinRange{<:Integer} cannot have non-integer step"))
        end
        return new(start, stop, len, lendiv)
    end
end

# base/range.jl:625-632
function LinRange{T}(start, stop, len::Integer) where T
    LinRange{T,promote_type(Int,typeof(len))}(start, stop, len)
end

function LinRange(start, stop, len::Integer)
    T = typeof((zero(stop) - zero(start)) / oneunit(len))
    LinRange{T}(start, stop, len)
end

# Calls
v0 = LinRange(1.0, 2.0, 0)
println((v0.start, v0.stop, v0.len))
v1 = LinRange(1.0, 2.0, 2)
println((v1.start, v1.stop, v1.len))
v2 = LinRange(1.0, 1.0, 1)
println((v2.start, v2.stop, v2.len))
v3 = LinRange(2.0, 1.0, 3)
println((v3.start, v3.stop, v3.len))
v4 = LinRange(1.0, 4.0, 3)
println((v4.start, v4.stop, v4.len))

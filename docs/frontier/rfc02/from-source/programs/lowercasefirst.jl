# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0983 is one program asking for lowercasefirst.
# which on the original calls selected strings/unicode.jl:814.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/strings/basic.jl:181
isempty(s::AbstractString) = iszero(ncodeunits(s)::Int)

# base/char.jl:286-295
# In Main, bitcast → Core.Intrinsics.bitcast.
@inline function +%(x::T, y::Integer) where {T<:AbstractChar}
    if x isa Char
        u = Int32((Core.Intrinsics.bitcast(UInt32, x) >> 24) % Int8)
        if u >= 0 # inline the runtime fast path
            z = u + y
            return 0 <= z < 0x80 ? Core.Intrinsics.bitcast(Char, (z % UInt32) << 24) : Char(UInt32(z))
        end
    end
    return T(Int32(x) + Int32(y))
end

# base/char.jl:299
# In Main, + → Base.:+.
Base.:+(x::AbstractChar, y::Integer) = x +% y

# base/strings/unicode.jl:318-319
# In Main, @assume_effects → Base.@assume_effects.
lowercase(c::T) where {T<:AbstractChar} = isascii(c) ? ('A' <= c <= 'Z' ? c + 0x20 : c) :
    T(Base.@assume_effects :foldable :nothrow @ccall utf8proc_tolower(c::UInt32)::UInt32)

# base/strings/unicode.jl:814-820
function lowercasefirst(s::AbstractString)
    isempty(s) && return ""
    c = s[1]
    c′ = lowercase(c)
    c == c′ ? convert(String, s) :
    string(c′, SubString(s, nextind(s, 1)))
end

# Calls
println(lowercasefirst(""))
println(lowercasefirst("a"))
println(lowercasefirst("é"))
println(lowercasefirst("ab cd"))
println(lowercasefirst("βγ"))
println(lowercasefirst("a\nb"))

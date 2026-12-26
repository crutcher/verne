# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0982 is one program asking for uppercasefirst.
# which on the original calls selected strings/unicode.jl:780.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/strings/basic.jl:181
isempty(s::AbstractString) = iszero(ncodeunits(s)::Int)

# base/char.jl:276-285
# In Main, bitcast → Core.Intrinsics.bitcast.
@inline function -%(x::T, y::Integer) where {T<:AbstractChar}
    if x isa Char
        u = Int32((Core.Intrinsics.bitcast(UInt32, x) >> 24) % Int8)
        if u >= 0 # inline the runtime fast path
            z = u - y
            return 0 <= z < 0x80 ? Core.Intrinsics.bitcast(Char, (z % UInt32) << 24) : Char(UInt32(z))
        end
    end
    return T(Int32(x) - Int32(y))
end

# base/char.jl:298
# In Main, - → Base.:-.
Base.:-(x::AbstractChar, y::Integer) = x -% y

# base/strings/unicode.jl:364-365
# In Main, @assume_effects → Base.@assume_effects.
titlecase(c::T) where {T<:AbstractChar} = isascii(c) ? ('a' <= c <= 'z' ? c - 0x20 : c) :
    T(Base.@assume_effects :foldable :nothrow @ccall utf8proc_totitle(c::UInt32)::UInt32)

# base/strings/unicode.jl:780-786
function uppercasefirst(s::AbstractString)
    isempty(s) && return ""
    c = s[1]
    c′ = titlecase(c)
    c == c′ ? convert(String, s) :
    string(c′, SubString(s, nextind(s, 1)))
end

# Calls
println(uppercasefirst(""))
println(uppercasefirst("a"))
println(uppercasefirst("é"))
println(uppercasefirst("ab cd"))
println(uppercasefirst("βγ"))
println(uppercasefirst("a\nb"))

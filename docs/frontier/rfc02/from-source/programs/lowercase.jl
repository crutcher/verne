# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0966 is one program asking for lowercase.
# which on the original calls selected strings/unicode.jl:318.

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

# Calls
println(lowercase('a'))
println(lowercase('Z'))
println(lowercase('0'))
println(lowercase('é'))
println(lowercase('β'))
println(lowercase('!'))

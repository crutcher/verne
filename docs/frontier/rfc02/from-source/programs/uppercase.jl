# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0967 is one program asking for uppercase.
# which on the original calls selected strings/unicode.jl:339.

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

# base/strings/unicode.jl:339-340
# In Main, @assume_effects → Base.@assume_effects.
uppercase(c::T) where {T<:AbstractChar} = isascii(c) ? ('a' <= c <= 'z' ? c - 0x20 : c) :
    T(Base.@assume_effects :foldable :nothrow @ccall utf8proc_toupper(c::UInt32)::UInt32)

# Calls
println(uppercase('a'))
println(uppercase('Z'))
println(uppercase('0'))
println(uppercase('é'))
println(uppercase('β'))
println(uppercase('!'))

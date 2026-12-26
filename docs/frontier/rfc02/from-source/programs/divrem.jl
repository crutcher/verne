# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0250 is one program asking for divrem.
# which on the original calls selected div.jl:275.

# base/int.jl:10
const BitSigned32_types      = (Int8, Int16, Int32)

# base/int.jl:14
const BitSigned64_types      = (BitSigned32_types..., Int64)

# base/int.jl:18
const BitSigned_types        = (BitSigned64_types..., Int128)

# base/int.jl:34
const BitSigned        = Union{BitSigned_types...}

# base/rounding.jl:48
struct RoundingMode{T} end

# base/rounding.jl:63
const RoundToZero = RoundingMode{:ToZero}()

# base/rounding.jl:70
const RoundUp = RoundingMode{:Up}()

# base/rounding.jl:77
const RoundDown = RoundingMode{:Down}()

# base/div.jl:275
divrem(x, y) = divrem(x, y, RoundToZero)

# base/div.jl:314-327
function divrem(a::T, b::T, r::Union{typeof(RoundUp),
                                     typeof(RoundDown),
                                     typeof(RoundToZero)}) where T<:BitSigned
    if r === RoundToZero
        d = div(a, b)
        (d, a - d * b)
    elseif r === RoundDown
        d = fld(a, b)
        (d, a -% d *% b)
    elseif r === RoundUp
        d = div(a, b, r)
        (d, a -% d *% b)
    end
end

# Calls
println(divrem(-2, 5))
println(divrem(0, 1))
println(divrem(1, 1))
println(divrem(6, -4))
println(divrem(7, 3))
println(divrem(36, 24))
println(divrem(-8, -3))

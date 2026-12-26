# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0593 is one program asking for UnitRange.
# which on the original calls selected range.jl:440.

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# base/number.jl:430
oneunit(x::T) where {T} = T(one(x))

# base/float.jl:3
const IEEEFloat = Union{Float16, Float32, Float64}

# base/rounding.jl:48
struct RoundingMode{T} end

# base/rounding.jl:63
const RoundToZero = RoundingMode{:ToZero}()

# base/rounding.jl:70
const RoundUp = RoundingMode{:Up}()

# base/rounding.jl:77
const RoundDown = RoundingMode{:Down}()

# base/rounding.jl:481
floor(x; kws...) = round(x, RoundDown; kws...)

# base/float.jl:459
# In Main, floor_llvm → Core.Intrinsics.floor_llvm.
round(x::IEEEFloat, ::RoundingMode{:Down})    = Core.Intrinsics.floor_llvm(x)

# base/range.jl:434-438
struct UnitRange{T<:Real} <: AbstractUnitRange{T}
    start::T
    stop::T
    UnitRange{T}(start::T, stop::T) where {T<:Real} = new(start, unitrange_last(start, stop))
end

# base/range.jl:440
UnitRange(start::T, stop::T) where {T<:Real} = UnitRange{T}(start, stop)

# base/range.jl:452-454
unitrange_last(start, stop) =
    stop >= start ? convert(typeof(stop), start + floor(stop - start)) :
                    convert(typeof(stop), start - oneunit(start - stop))

# Calls
v0 = UnitRange(0.0, 1.0)
println((v0.start, v0.stop))
v1 = UnitRange(1.0, 0.0)
println((v1.start, v1.stop))
v2 = UnitRange(1.0, 1.0)
println((v2.start, v2.stop))
v3 = UnitRange(-2.0, 2.0)
println((v3.start, v3.stop))
v4 = UnitRange(0.5, 2.5)
println((v4.start, v4.stop))

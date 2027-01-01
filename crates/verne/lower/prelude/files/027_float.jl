# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:649-677 made 671
function <=(x::Float32, y::UInt128)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < Inf32)) & (unsafe_trunc(UInt128, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float64, y::UInt128)
    fy = (Float64)(y)
    ((x == fy) & (fy != 3.402823669209385e38)) & (y == unsafe_trunc(UInt128, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt128 == x::Float64 = x == y

#@ base/float.jl:649-677 made 658
function <(x::UInt128, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 3.402823669209385e38) | (x < unsafe_trunc(UInt128, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::UInt128, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 3.402823669209385e38) | (x <= unsafe_trunc(UInt128, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float64, y::UInt128)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 3.402823669209385e38)) & (unsafe_trunc(UInt128, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float64, y::UInt128)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 3.402823669209385e38)) & (unsafe_trunc(UInt128, fy) <= y)
end

#@ base/float.jl:678-689 made 680
x::Float16 == y::Union{Int128, UInt128, Int64, UInt64} = Float64(x) == Float64(y)

#@ base/float.jl:678-689 made 681
x::Union{Int128, UInt128, Int64, UInt64} == y::Float16 = Float64(x) == Float64(y)

#@ base/float.jl:678-689 made 683
x::Union{Float16, Float32} == y::Union{Int32, UInt32} = Float64(x) == Float64(y)

#@ base/float.jl:678-689 made 684
x::Union{Int32, UInt32} == y::Union{Float16, Float32} = Float64(x) == Float64(y)

#@ base/float.jl:678-689 made 686
x::Float16 == y::Union{Int16, UInt16} = Float32(x) == Float32(y)

#@ base/float.jl:678-689 made 687
x::Union{Int16, UInt16} == y::Float16 = Float32(x) == Float32(y)

#@ base/float.jl:678-689 made 680
x::Float16 < y::Union{Int128, UInt128, Int64, UInt64} = Float64(x) < Float64(y)

#@ base/float.jl:678-689 made 681
x::Union{Int128, UInt128, Int64, UInt64} < y::Float16 = Float64(x) < Float64(y)

#@ base/float.jl:678-689 made 683
x::Union{Float16, Float32} < y::Union{Int32, UInt32} = Float64(x) < Float64(y)

#@ base/float.jl:678-689 made 684
x::Union{Int32, UInt32} < y::Union{Float16, Float32} = Float64(x) < Float64(y)

#@ base/float.jl:678-689 made 686
x::Float16 < y::Union{Int16, UInt16} = Float32(x) < Float32(y)

#@ base/float.jl:678-689 made 687
x::Union{Int16, UInt16} < y::Float16 = Float32(x) < Float32(y)

#@ base/float.jl:678-689 made 680
x::Float16 <= y::Union{Int128, UInt128, Int64, UInt64} = Float64(x) <= Float64(y)

#@ base/float.jl:678-689 made 681
x::Union{Int128, UInt128, Int64, UInt64} <= y::Float16 = Float64(x) <= Float64(y)

#@ base/float.jl:678-689 made 683
x::Union{Float16, Float32} <= y::Union{Int32, UInt32} = Float64(x) <= Float64(y)

#@ base/float.jl:678-689 made 684
x::Union{Int32, UInt32} <= y::Union{Float16, Float32} = Float64(x) <= Float64(y)

#@ base/float.jl:678-689 made 686
x::Float16 <= y::Union{Int16, UInt16} = Float32(x) <= Float32(y)

#@ base/float.jl:678-689 made 687
x::Union{Int16, UInt16} <= y::Float16 = Float32(x) <= Float32(y)

#@ base/float.jl:692-692
abs(x::IEEEFloat) = abs_float(x)

#@ base/float.jl:702-702
isnan(x::AbstractFloat) = (x != x)::Bool

#@ base/float.jl:703-703
isnan(x::Number) = false

#@ base/float.jl:705-705
isfinite(x::AbstractFloat) = !(isnan(x - x)::Bool)

#@ base/float.jl:706-706
isfinite(x::Real) = decompose(x)[3] != 0

#@ base/float.jl:707-707
isfinite(x::Integer) = true

#@ base/float.jl:716-716
isinf(x::Real) = !isnan(x) & !isfinite(x)

#@ base/float.jl:717-717
isinf(x::IEEEFloat) = abs(x) === oftype(x, Inf)

#@ base/float.jl:745-745
decompose(x::Integer) = x, 0, 1

#@ base/float.jl:747-756
function decompose(x::Float16)::NTuple{3,Int}
    isnan(x) && return 0, 0, 0
    isinf(x) && return ifelse(x < 0, -1, 1), 0, 0
    n = reinterpret(UInt16, x)
    s = (n & 0x03ff) % Int16
    e = ((n & 0x7c00) >> 10) % Int
    s |= Int16(e != 0) << 10
    d = ifelse(signbit(x), -1, 1)
    s%Int, e - 25 + (e == 0), d
end

#@ base/float.jl:758-767
function decompose(x::Float32)::NTuple{3,Int}
    isnan(x) && return 0, 0, 0
    isinf(x) && return ifelse(x < 0, -1, 1), 0, 0
    n = reinterpret(UInt32, x)
    s = (n & 0x007fffff) % Int32
    e = ((n & 0x7f800000) >> 23) % Int
    s |= Int32(e != 0) << 23
    d = ifelse(signbit(x), -1, 1)
    s%Int, e - 150 + (e == 0), d
end

#@ base/float.jl:769-778
function decompose(x::Float64)::Tuple{Int64, Int, Int}
    isnan(x) && return 0, 0, 0
    isinf(x) && return ifelse(x < 0, -1, 1), 0, 0
    n = reinterpret(UInt64, x)
    s = (n & 0x000fffffffffffff) % Int64
    e = ((n & 0x7ff0000000000000) >> 52) % Int
    s |= Int64(e != 0) << 52
    d = ifelse(signbit(x), -1, 1)
    s, e - 1075 + (e == 0), d
end

#@ base/float.jl:795-795
function precision end

#@ base/float.jl:797-797
_precision_with_base_2(::Type{Float16}) = 11

#@ base/float.jl:798-798
_precision_with_base_2(::Type{Float32}) = 24

#@ base/float.jl:799-799
_precision_with_base_2(::Type{Float64}) = 53

#@ base/float.jl:800-803
function _precision_in_base(p, base::Integer)
    base > 1 || throw(DomainError(base, "`base` cannot be less than 2."))
    return base == 2 ? Int(p) : floor(Int, p / log2(base))
end

#@ base/float.jl:804-804
_precision(x, base::Integer) = _precision_in_base(_precision_with_base_2(x), base)

#@ base/float.jl:805-805
_precision(::Type{T}, base::Integer) where {T} = _precision_in_base(_precision_with_base_2(T), base)

#@ base/float.jl:806-806
precision(::Type{T}; base::Integer=2) where {T<:AbstractFloat} = _precision(T, base)

#@ base/float.jl:807-807
precision(::T; base::Integer=2) where {T<:AbstractFloat} = precision(T; base)

#@ base/float.jl:808-808
precision(::Type{Union{}}, slurp...; kwargs...) = throw(MethodError(precision, (Union{}, slurp...)))

#@ base/float.jl:811-846
function _nextfloat(f::IEEEFloat, dneg::Bool, da::Integer)
    # da must be > 0
    F = typeof(f)
    fumax = reinterpret(Unsigned, F(Inf))
    U = typeof(fumax)

    isnan(f) && return f
    fi = reinterpret(Signed, f)
    fneg = fi < 0
    fu = unsigned(fi & typemax(fi))

    if da > typemax(U)
        fneg = dneg
        fu = fumax
    else
        du = da % U
        if fneg ⊻ dneg
            if du > fu
                fu = min(fumax, du - fu)
                fneg = !fneg
            else
                fu = fu - du
            end
        else
            if fumax - fu < du
                fu = fumax
            else
                fu = fu + du
            end
        end
    end
    if fneg
        fu |= sign_mask(F)
    end
    reinterpret(F, fu)
end

#@ base/float.jl:854-854
nextfloat(f::AbstractFloat, d::Integer) = _nextfloat(f, isnegative(d), uabs(d))

#@ base/float.jl:864-864
nextfloat(x::AbstractFloat) = nextfloat(x, 1)

#@ base/float.jl:872-872
prevfloat(x::AbstractFloat, d::Integer) = _nextfloat(x, ispositive(d), uabs(d))

#@ base/float.jl:880-880
prevfloat(x::AbstractFloat) = nextfloat(x, -1)

#@ base/float.jl:954-957
function issubnormal(x::T) where {T<:IEEEFloat}
    y = reinterpret(Unsigned, x)
    (y & exponent_mask(T) == 0) & (y & significand_mask(T) != 0)
end

#@ base/float.jl:959-959
ispow2(x::AbstractFloat) = !iszero(x) && frexp(x)[1] == 0.5

#@ base/float.jl:960-960
iseven(x::AbstractFloat) = isinteger(x) && (abs(x) > maxintfloat(x) || iseven(Integer(x)))

#@ base/float.jl:961-961
isodd(x::AbstractFloat) = isinteger(x) && abs(x) ≤ maxintfloat(x) && isodd(Integer(x))

#@ base/float.jl:963-984 made 964
typemin(::Type{Float16}) = -Inf16

#@ base/float.jl:963-984 made 965
typemax(::Type{Float16}) = Inf16

#@ base/float.jl:963-984 made 966
typemin(::Type{Float32}) = -Inf32

#@ base/float.jl:963-984 made 967
typemax(::Type{Float32}) = Inf32

#@ base/float.jl:963-984 made 968
typemin(::Type{Float64}) = -Inf

#@ base/float.jl:963-984 made 969
typemax(::Type{Float64}) = Inf

#@ base/float.jl:963-984 made 970
(typemin(x::T) where T <: Real) = typemin(T)

#@ base/float.jl:963-984 made 971
(typemax(x::T) where T <: Real) = typemax(T)

#@ base/float.jl:963-984 made 973
floatmin(::Type{Float16}) = Float16(6.104e-5)

#@ base/float.jl:963-984 made 974
floatmin(::Type{Float32}) = 1.1754944f-38

#@ base/float.jl:963-984 made 975
floatmin(::Type{Float64}) = 2.2250738585072014e-308

#@ base/float.jl:963-984 made 976
floatmax(::Type{Float16}) = Float16(6.55e4)

#@ base/float.jl:963-984 made 977
floatmax(::Type{Float32}) = 3.4028235f38

#@ base/float.jl:963-984 made 978
floatmax(::Type{Float64}) = 1.7976931348623157e308

#@ base/float.jl:963-984 made 980
eps(::Type{Float16}) = Float16(0.000977)

#@ base/float.jl:963-984 made 981
eps(::Type{Float32}) = 1.1920929f-7

#@ base/float.jl:963-984 made 982
eps(::Type{Float64}) = 2.220446049250313e-16

#@ base/float.jl:963-984 made 983
eps() = eps(Float64)

#@ base/float.jl:986-986
eps(x::AbstractFloat) = isfinite(x) ? abs(x) >= floatmin(x) ? ldexp(eps(typeof(x)), exponent(x)) : nextfloat(zero(x)) : oftype(x, NaN)

#@ base/float.jl:988-996
function eps(x::T) where T<:IEEEFloat
    # For isfinite(x), toggling the LSB will produce either prevfloat(x) or
    # nextfloat(x) but will never change the sign or exponent.
    # For !isfinite(x), this will map Inf to NaN and NaN to NaN or Inf.
    y = reinterpret(T, reinterpret(Unsigned, x) ⊻ true)
    # The absolute difference between these values is eps(x). This is true even
    # for Inf/NaN values.
    return abs(x - y)
end

#@ base/float.jl:997-997
eps(::Type{Union{}}, slurp...) = throw(MethodError(eps, (Union{}, slurp...)))

#@ base/float.jl:1020-1020
floatmin(x::T) where {T<:AbstractFloat} = floatmin(T)

#@ base/float.jl:1046-1046
floatmax(x::T) where {T<:AbstractFloat} = floatmax(T)

# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:882-932 made 915
function round(::Type{Int64}, x::Float16, ::RoundingMode{:ToZero})
    if -Inf16 < x && x < Inf16
        return unsafe_trunc(Int64, x)
    else
        throw(InexactError(:round, Int64, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 915
function round(::Type{Int64}, x::Float32, ::RoundingMode{:ToZero})
    if -9.223372f18 <= x && x < 9.223372f18
        return unsafe_trunc(Int64, x)
    else
        throw(InexactError(:round, Int64, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 915
function round(::Type{Int64}, x::Float64, ::RoundingMode{:ToZero})
    if -9.223372036854776e18 <= x && x < 9.223372036854776e18
        return unsafe_trunc(Int64, x)
    else
        throw(InexactError(:round, Int64, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 915
function round(::Type{Int128}, x::Float16, ::RoundingMode{:ToZero})
    if -Inf16 < x && x < Inf16
        return unsafe_trunc(Int128, x)
    else
        throw(InexactError(:round, Int128, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 915
function round(::Type{Int128}, x::Float32, ::RoundingMode{:ToZero})
    if -1.7014118f38 <= x && x < 1.7014118f38
        return unsafe_trunc(Int128, x)
    else
        throw(InexactError(:round, Int128, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 915
function round(::Type{Int128}, x::Float64, ::RoundingMode{:ToZero})
    if -1.7014118346046923e38 <= x && x < 1.7014118346046923e38
        return unsafe_trunc(Int128, x)
    else
        throw(InexactError(:round, Int128, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt8}, x::Float16, ::RoundingMode{:ToZero})
    if Float16(-1.0) < x < Float16(256.0)
        return unsafe_trunc(UInt8, x)
    else
        throw(InexactError(:round, UInt8, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt8}, x::Float32, ::RoundingMode{:ToZero})
    if -1.0f0 < x < 256.0f0
        return unsafe_trunc(UInt8, x)
    else
        throw(InexactError(:round, UInt8, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt8}, x::Float64, ::RoundingMode{:ToZero})
    if -1.0 < x < 256.0
        return unsafe_trunc(UInt8, x)
    else
        throw(InexactError(:round, UInt8, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt16}, x::Float16, ::RoundingMode{:ToZero})
    if Float16(-1.0) < x < Inf16
        return unsafe_trunc(UInt16, x)
    else
        throw(InexactError(:round, UInt16, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt16}, x::Float32, ::RoundingMode{:ToZero})
    if -1.0f0 < x < 65536.0f0
        return unsafe_trunc(UInt16, x)
    else
        throw(InexactError(:round, UInt16, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt16}, x::Float64, ::RoundingMode{:ToZero})
    if -1.0 < x < 65536.0
        return unsafe_trunc(UInt16, x)
    else
        throw(InexactError(:round, UInt16, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt32}, x::Float16, ::RoundingMode{:ToZero})
    if Float16(-1.0) < x < Inf16
        return unsafe_trunc(UInt32, x)
    else
        throw(InexactError(:round, UInt32, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt32}, x::Float32, ::RoundingMode{:ToZero})
    if -1.0f0 < x < 4.2949673f9
        return unsafe_trunc(UInt32, x)
    else
        throw(InexactError(:round, UInt32, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt32}, x::Float64, ::RoundingMode{:ToZero})
    if -1.0 < x < 4.294967296e9
        return unsafe_trunc(UInt32, x)
    else
        throw(InexactError(:round, UInt32, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt64}, x::Float16, ::RoundingMode{:ToZero})
    if Float16(-1.0) < x < Inf16
        return unsafe_trunc(UInt64, x)
    else
        throw(InexactError(:round, UInt64, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt64}, x::Float32, ::RoundingMode{:ToZero})
    if -1.0f0 < x < 1.8446744f19
        return unsafe_trunc(UInt64, x)
    else
        throw(InexactError(:round, UInt64, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt64}, x::Float64, ::RoundingMode{:ToZero})
    if -1.0 < x < 1.8446744073709552e19
        return unsafe_trunc(UInt64, x)
    else
        throw(InexactError(:round, UInt64, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt128}, x::Float16, ::RoundingMode{:ToZero})
    if Float16(-1.0) < x < Inf16
        return unsafe_trunc(UInt128, x)
    else
        throw(InexactError(:round, UInt128, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt128}, x::Float32, ::RoundingMode{:ToZero})
    if -1.0f0 < x < Inf32
        return unsafe_trunc(UInt128, x)
    else
        throw(InexactError(:round, UInt128, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{UInt128}, x::Float64, ::RoundingMode{:ToZero})
    if -1.0 < x < 3.402823669209385e38
        return unsafe_trunc(UInt128, x)
    else
        throw(InexactError(:round, UInt128, x, RoundToZero))
    end
end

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

#@ base/float.jl:1048-1048
floatmin() = floatmin(Float64)

#@ base/float.jl:1049-1049
floatmax() = floatmax(Float64)

#@ base/float.jl:1050-1050
floatmin(::Type{Union{}}, slurp...) = throw(MethodError(floatmin, (Union{}, slurp...)))

#@ base/float.jl:1051-1051
floatmax(::Type{Union{}}, slurp...) = throw(MethodError(floatmax, (Union{}, slurp...)))

#@ base/float.jl:1134-1134
bswap(x::IEEEFloat) = bswap_int(x)

#@ base/float.jl:1137-1137
uinttype(::Type{Float64}) = UInt64

#@ base/float.jl:1138-1138
uinttype(::Type{Float32}) = UInt32

#@ base/float.jl:1139-1139
uinttype(::Type{Float16}) = UInt16

#@ base/float.jl:1140-1140
inttype(::Type{Float64}) = Int64

#@ base/float.jl:1141-1141
inttype(::Type{Float32}) = Int32

#@ base/float.jl:1142-1142
inttype(::Type{Float16}) = Int16

#@ base/float.jl:1144-1144
floattype(::Type{UInt64}) = Float64

#@ base/float.jl:1145-1145
floattype(::Type{UInt32}) = Float32

#@ base/float.jl:1146-1146
floattype(::Type{UInt16}) = Float16

#@ base/float.jl:1147-1147
floattype(::Type{Int64}) = Float64

#@ base/float.jl:1148-1148
floattype(::Type{Int32}) = Float32

#@ base/float.jl:1149-1149
floattype(::Type{Int16}) = Float16

#@ base/float.jl:1167-1167
float(A::AbstractArray{<:AbstractFloat}) = A

#@ base/float.jl:1169-1174
function float(A::AbstractArray{T}) where T
    if !isconcretetype(T)
        error("`float` not defined on abstractly-typed arrays; please convert to a more specific type")
    end
    convert(AbstractArray{typeof(float(zero(T)))}, A)
end

#@ base/float.jl:1176-1176
float(r::StepRange) = float(r.start):float(r.step):float(last(r))

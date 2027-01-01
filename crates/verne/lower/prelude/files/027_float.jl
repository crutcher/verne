# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/float.jl:882-932 made 889
function round(::Type{Int8}, x::Float16, ::RoundingMode{:ToZero})
    if Float16(-129.0) < x < Float16(128.0)
        return unsafe_trunc(Int8, x)
    else
        throw(InexactError(:round, Int8, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{Int8}, x::Float32, ::RoundingMode{:ToZero})
    if -129.0f0 < x < 128.0f0
        return unsafe_trunc(Int8, x)
    else
        throw(InexactError(:round, Int8, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{Int8}, x::Float64, ::RoundingMode{:ToZero})
    if -129.0 < x < 128.0
        return unsafe_trunc(Int8, x)
    else
        throw(InexactError(:round, Int8, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 915
function round(::Type{Int16}, x::Float16, ::RoundingMode{:ToZero})
    if Float16(-3.277e4) <= x && x < Float16(3.277e4)
        return unsafe_trunc(Int16, x)
    else
        throw(InexactError(:round, Int16, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{Int16}, x::Float32, ::RoundingMode{:ToZero})
    if -32769.0f0 < x < 32768.0f0
        return unsafe_trunc(Int16, x)
    else
        throw(InexactError(:round, Int16, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{Int16}, x::Float64, ::RoundingMode{:ToZero})
    if -32769.0 < x < 32768.0
        return unsafe_trunc(Int16, x)
    else
        throw(InexactError(:round, Int16, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 915
function round(::Type{Int32}, x::Float16, ::RoundingMode{:ToZero})
    if -Inf16 < x && x < Inf16
        return unsafe_trunc(Int32, x)
    else
        throw(InexactError(:round, Int32, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 915
function round(::Type{Int32}, x::Float32, ::RoundingMode{:ToZero})
    if -2.1474836f9 <= x && x < 2.1474836f9
        return unsafe_trunc(Int32, x)
    else
        throw(InexactError(:round, Int32, x, RoundToZero))
    end
end

#@ base/float.jl:882-932 made 889
function round(::Type{Int32}, x::Float64, ::RoundingMode{:ToZero})
    if -2.147483649e9 < x < 2.147483648e9
        return unsafe_trunc(Int32, x)
    else
        throw(InexactError(:round, Int32, x, RoundToZero))
    end
end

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

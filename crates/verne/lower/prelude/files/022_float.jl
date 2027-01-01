# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::UInt64)
    fy = (Float32)(y)
    ((x == fy) & (fy != 1.8446744f19)) & (y == unsafe_trunc(UInt64, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt64 == x::Float32 = x == y

#@ base/float.jl:649-677 made 658
function <(x::UInt64, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744f19) | (x < unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::UInt64, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744f19) | (x <= unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float32, y::UInt64)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744f19)) & (unsafe_trunc(UInt64, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float32, y::UInt64)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744f19)) & (unsafe_trunc(UInt64, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float64, y::UInt64)
    fy = (Float64)(y)
    ((x == fy) & (fy != 1.8446744073709552e19)) & (y == unsafe_trunc(UInt64, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt64 == x::Float64 = x == y

#@ base/float.jl:649-677 made 658
function <(x::UInt64, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744073709552e19) | (x < unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::UInt64, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744073709552e19) | (x <= unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float64, y::UInt64)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744073709552e19)) & (unsafe_trunc(UInt64, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float64, y::UInt64)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744073709552e19)) & (unsafe_trunc(UInt64, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::Int128)
    fy = (Float32)(y)
    ((x == fy) & (fy != 1.7014118f38)) & (y == unsafe_trunc(Int128, fy))
end

#@ base/float.jl:649-677 made 656
y::Int128 == x::Float32 = x == y

#@ base/float.jl:649-677 made 658
function <(x::Int128, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118f38) | (x < unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::Int128, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118f38) | (x <= unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float32, y::Int128)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118f38)) & (unsafe_trunc(Int128, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float32, y::Int128)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118f38)) & (unsafe_trunc(Int128, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float64, y::Int128)
    fy = (Float64)(y)
    ((x == fy) & (fy != 1.7014118346046923e38)) & (y == unsafe_trunc(Int128, fy))
end

#@ base/float.jl:649-677 made 656
y::Int128 == x::Float64 = x == y

#@ base/float.jl:649-677 made 658
function <(x::Int128, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118346046923e38) | (x < unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::Int128, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118346046923e38) | (x <= unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float64, y::Int128)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118346046923e38)) & (unsafe_trunc(Int128, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float64, y::Int128)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118346046923e38)) & (unsafe_trunc(Int128, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::UInt128)
    fy = (Float32)(y)
    ((x == fy) & (fy != Inf32)) & (y == unsafe_trunc(UInt128, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt128 == x::Float32 = x == y

#@ base/float.jl:649-677 made 658
function <(x::UInt128, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == Inf32) | (x < unsafe_trunc(UInt128, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::UInt128, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == Inf32) | (x <= unsafe_trunc(UInt128, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float32, y::UInt128)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < Inf32)) & (unsafe_trunc(UInt128, fy) < y)
end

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

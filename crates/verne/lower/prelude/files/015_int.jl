# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/int.jl:579-579
(<=)(x::T, y::T) where {T<:BitUnsigned} = ule_int(x, y)

#@ base/int.jl:581-581
==(x::BitSigned, y::BitUnsigned) = y == x

#@ base/int.jl:582-582
<(x::BitSigned, y::BitUnsigned) = !(y <= x)

#@ base/int.jl:583-583
<=(x::BitSigned, y::BitUnsigned) = !(y < x)

#@ base/int.jl:585-593 made 586
function ==(x::BitUnsigned, y::BitSigned)
    if Core.sizeof(x) < Core.sizeof(y)
        (typeof(y))(x) == y
    else
        (y >= 0) & (x == unsigned(y) % typeof(x))
    end
end

#@ base/int.jl:585-593 made 586
function <(x::BitUnsigned, y::BitSigned)
    if Core.sizeof(x) < Core.sizeof(y)
        (typeof(y))(x) < y
    else
        (y >= 0) & (x < unsigned(y) % typeof(x))
    end
end

#@ base/int.jl:585-593 made 586
function <=(x::BitUnsigned, y::BitSigned)
    if Core.sizeof(x) < Core.sizeof(y)
        (typeof(y))(x) <= y
    else
        (y >= 0) & (x <= unsigned(y) % typeof(x))
    end
end

#@ base/int.jl:595-598
function max(x::S, y::T) where {S <: BitInteger, T <: BitInteger}
    R = promote_type(S, T)
    ifelse(x < y, y % R, x % R)
end

#@ base/int.jl:600-600
min(x::S, y::BitUnsigned) where S <: BitSigned = ifelse(x < y, x, y % S)

#@ base/int.jl:601-601
min(x::BitUnsigned, y::T) where T <: BitSigned = ifelse(x < y, x % T, y)

#@ base/int.jl:603-603
minmax(x::BitInteger, y::BitInteger) = (min(x, y), max(x, y))

#@ base/int.jl:608-608
>>(x::BitSigned,   y::BitUnsigned) = ashr_int(x, y)

#@ base/int.jl:609-609
>>(x::BitUnsigned, y::BitUnsigned) = lshr_int(x, y)

#@ base/int.jl:610-610
<<(x::BitInteger,  y::BitUnsigned) = shl_int(x, y)

#@ base/int.jl:611-611
>>>(x::BitInteger, y::BitUnsigned) = lshr_int(x, y)

#@ base/int.jl:615-616
>>(x::BitInteger, y::Int) =
    ifelse(0 <= y, x >> unsigned(y), x << unsigned(-y))

#@ base/int.jl:617-618
<<(x::BitInteger, y::Int) =
    ifelse(0 <= y, x << unsigned(y), x >> unsigned(-y))

#@ base/int.jl:619-620
>>>(x::BitInteger, y::Int) =
    ifelse(0 <= y, x >>> unsigned(y), x << unsigned(-y))

#@ base/int.jl:622-638 made 625
rem(x::Int16, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt8, ::Type{Int8}) = bitcast(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt16, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt32, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int8}) = convert(Int8, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int16}) = sext_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int16}) = convert(Int16, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt16, ::Type{Int16}) = bitcast(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt32, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int16}) = convert(Int16, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int32}) = sext_int(Int32, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{Int32}) = sext_int(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int32}) = convert(Int32, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{Int32}) = convert(Int32, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt32, ::Type{Int32}) = bitcast(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int32}) = convert(Int32, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int64}) = sext_int(Int64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{Int64}) = sext_int(Int64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int32, ::Type{Int64}) = sext_int(Int64, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int64}) = trunc_int(Int64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt32, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt64, ::Type{Int64}) = bitcast(Int64, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int64}) = trunc_int(Int64, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int32, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int64, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt32, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt64, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt128, ::Type{Int128}) = bitcast(Int128, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 635
rem(x::Int8, ::Type{UInt8}) = bitcast(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int16, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt16, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt32, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{UInt8}) = convert(UInt8, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{UInt16}) = sext_int(UInt16, x)

#@ base/int.jl:622-638 made 635
rem(x::Int16, ::Type{UInt16}) = bitcast(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{UInt16}) = convert(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt32, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{UInt16}) = convert(UInt16, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{UInt32}) = sext_int(UInt32, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{UInt32}) = sext_int(UInt32, x)

#@ base/int.jl:622-638 made 635
rem(x::Int32, ::Type{UInt32}) = bitcast(UInt32, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{UInt32}) = trunc_int(UInt32, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{UInt32}) = trunc_int(UInt32, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{UInt32}) = convert(UInt32, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{UInt32}) = convert(UInt32, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{UInt32}) = trunc_int(UInt32, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{UInt32}) = trunc_int(UInt32, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{UInt32}) = convert(UInt32, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{UInt64}) = sext_int(UInt64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{UInt64}) = sext_int(UInt64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int32, ::Type{UInt64}) = sext_int(UInt64, x)

#@ base/int.jl:622-638 made 635
rem(x::Int64, ::Type{UInt64}) = bitcast(UInt64, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{UInt64}) = trunc_int(UInt64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{UInt64}) = convert(UInt64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{UInt64}) = convert(UInt64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt32, ::Type{UInt64}) = convert(UInt64, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{UInt64}) = trunc_int(UInt64, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{UInt64}) = convert(UInt64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{UInt128}) = sext_int(UInt128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{UInt128}) = sext_int(UInt128, x)

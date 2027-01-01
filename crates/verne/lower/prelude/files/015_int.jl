# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/int.jl:622-638 made 630
rem(x::Int32, ::Type{UInt128}) = sext_int(UInt128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int64, ::Type{UInt128}) = sext_int(UInt128, x)

#@ base/int.jl:622-638 made 635
rem(x::Int128, ::Type{UInt128}) = bitcast(UInt128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{UInt128}) = convert(UInt128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{UInt128}) = convert(UInt128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt32, ::Type{UInt128}) = convert(UInt128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt64, ::Type{UInt128}) = convert(UInt128, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{UInt128}) = convert(UInt128, x)

#@ base/int.jl:699-699
rem(x::T, ::Type{T}) where {T<:Integer} = x

#@ base/int.jl:700-700
rem(x::Signed, ::Type{Unsigned}) = x % unsigned(typeof(x))

#@ base/int.jl:701-701
rem(x::Unsigned, ::Type{Signed}) = x % signed(typeof(x))

#@ base/int.jl:702-702
rem(x::Integer, T::Type{<:Integer}) = convert(T, x)  # `x % T` falls back to `convert`

#@ base/int.jl:703-703
rem(x::Integer, ::Type{Bool}) = ((x & 1) != 0)

#@ base/int.jl:704-704
rem(x, ::Type{Union{}}, slurp...) = throw(MethodError(rem, (x, Union{}, slurp...)))

#@ base/int.jl:705-705
mod(x::Integer, ::Type{T}) where {T<:Integer} = rem(x, T)

#@ base/int.jl:706-706
mod(x, ::Type{Union{}}, slurp...) = throw(MethodError(mod, (x, Union{}, slurp...)))

#@ base/int.jl:708-708
unsafe_trunc(::Type{T}, x::Integer) where {T<:Integer} = rem(x, T)

#@ base/int.jl:709-709
unsafe_trunc(::Type{Union{}}, slurp...) = throw(MethodError(unsafe_trunc, (Union{}, slurp...)))

#@ base/int.jl:813-813
promote_rule(::Type{Int16}, ::Union{Type{Int8}, Type{UInt8}}) = Int16

#@ base/int.jl:814-814
promote_rule(::Type{Int32}, ::Union{Type{Int16}, Type{Int8}, Type{UInt16}, Type{UInt8}}) = Int32

#@ base/int.jl:815-815
promote_rule(::Type{Int64}, ::Union{Type{Int16}, Type{Int32}, Type{Int8}, Type{UInt16}, Type{UInt32}, Type{UInt8}}) = Int64

#@ base/int.jl:816-816
promote_rule(::Type{Int128}, ::Union{Type{Int16}, Type{Int32}, Type{Int64}, Type{Int8}, Type{UInt16}, Type{UInt32}, Type{UInt64}, Type{UInt8}}) = Int128

#@ base/int.jl:817-817
promote_rule(::Type{UInt16}, ::Union{Type{Int8}, Type{UInt8}}) = UInt16

#@ base/int.jl:818-818
promote_rule(::Type{UInt32}, ::Union{Type{Int16}, Type{Int8}, Type{UInt16}, Type{UInt8}}) = UInt32

#@ base/int.jl:819-819
promote_rule(::Type{UInt64}, ::Union{Type{Int16}, Type{Int32}, Type{Int8}, Type{UInt16}, Type{UInt32}, Type{UInt8}}) = UInt64

#@ base/int.jl:820-820
promote_rule(::Type{UInt128}, ::Union{Type{Int16}, Type{Int32}, Type{Int64}, Type{Int8}, Type{UInt16}, Type{UInt32}, Type{UInt64}, Type{UInt8}}) = UInt128

#@ base/int.jl:822-822
promote_rule(::Type{UInt8},   ::Type{Int8}  ) = UInt8

#@ base/int.jl:823-823
promote_rule(::Type{UInt16},  ::Type{Int16} ) = UInt16

#@ base/int.jl:824-824
promote_rule(::Type{UInt32},  ::Type{Int32} ) = UInt32

#@ base/int.jl:825-825
promote_rule(::Type{UInt64},  ::Type{Int64} ) = UInt64

#@ base/int.jl:826-826
promote_rule(::Type{UInt128}, ::Type{Int128}) = UInt128

#@ base/int.jl:860-860
function typemin end

#@ base/int.jl:889-889
function typemax end

#@ base/int.jl:891-891
typemin(::Type{Int8  }) = Int8(-128)

#@ base/int.jl:892-892
typemax(::Type{Int8  }) = Int8(127)

#@ base/int.jl:893-893
typemin(::Type{UInt8 }) = UInt8(0)

#@ base/int.jl:894-894
typemax(::Type{UInt8 }) = UInt8(255)

#@ base/int.jl:895-895
typemin(::Type{Int16 }) = Int16(-32768)

#@ base/int.jl:896-896
typemax(::Type{Int16 }) = Int16(32767)

#@ base/int.jl:897-897
typemin(::Type{UInt16}) = UInt16(0)

#@ base/int.jl:898-898
typemax(::Type{UInt16}) = UInt16(65535)

#@ base/int.jl:899-899
typemin(::Type{Int32 }) = Int32(-2147483648)

#@ base/int.jl:900-900
typemax(::Type{Int32 }) = Int32(2147483647)

#@ base/int.jl:901-901
typemin(::Type{UInt32}) = UInt32(0)

#@ base/int.jl:902-902
typemax(::Type{UInt32}) = UInt32(4294967295)

#@ base/int.jl:903-903
typemin(::Type{Int64 }) = -9223372036854775808

#@ base/int.jl:904-904
typemax(::Type{Int64 }) = 9223372036854775807

#@ base/int.jl:905-905
typemin(::Type{UInt64}) = UInt64(0)

#@ base/int.jl:906-906
typemax(::Type{UInt64}) = 0xffffffffffffffff

#@ base/int.jl:907-907 made 907
typemin(::Type{UInt128}) = 0x00000000000000000000000000000000

#@ base/int.jl:908-908 made 908
typemax(::Type{UInt128}) = 0xffffffffffffffffffffffffffffffff

#@ base/int.jl:909-909 made 909
typemin(::Type{Int128}) = -170141183460469231731687303715884105728

#@ base/int.jl:910-910 made 910
typemax(::Type{Int128}) = 170141183460469231731687303715884105727

#@ base/int.jl:911-911
typemin(::Type{Union{}}, slurp...) = throw(MethodError(typemin, (Union{}, slurp...)))

#@ base/int.jl:912-912
typemax(::Type{Union{}}, slurp...) = throw(MethodError(typemax, (Union{}, slurp...)))

#@ base/int.jl:915-915
widen(::Type{Int8}) = Int16

#@ base/int.jl:916-916
widen(::Type{Int16}) = Int32

#@ base/int.jl:917-917
widen(::Type{Int32}) = Int64

#@ base/int.jl:918-918
widen(::Type{Int64}) = Int128

#@ base/int.jl:919-919
widen(::Type{UInt8}) = UInt16

#@ base/int.jl:920-920
widen(::Type{UInt16}) = UInt32

#@ base/int.jl:921-921
widen(::Type{UInt32}) = UInt64

#@ base/int.jl:922-922
widen(::Type{UInt64}) = UInt128

#@ base/int.jl:927-927
widemul(x::Signed,y::Unsigned) = widen(x) * signed(widen(y))

#@ base/int.jl:928-928
widemul(x::Unsigned,y::Signed) = signed(widen(x)) * widen(y)

#@ base/int.jl:930-930
widemul(x::Bool,y::Bool) = x * y

#@ base/int.jl:931-931
widemul(x::Bool,y::Number) = x * y

#@ base/int.jl:932-932
widemul(x::Number,y::Bool) = x * y

# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/missing.jl:14-16
struct MissingException <: Exception
    msg::AbstractString
end

#@ base/missing.jl:39-39
nonmissingtype(@nospecialize(T::Type)) = typesplit(T, Missing)

#@ base/missing.jl:41-46
function nonmissingtype_checked(T::Type)
    R = nonmissingtype(T)
    R >: T && error("could not compute non-missing type")
    R <: Union{} && error("cannot convert a value to missing for assignment")
    return R
end

#@ base/missing.jl:48-48
promote_rule(T::Type{Missing}, S::Type) = Union{S, Missing}

#@ base/missing.jl:49-49
promote_rule(T::Type{Union{Nothing, Missing}}, S::Type) = Union{S, Nothing, Missing}

#@ base/missing.jl:50-59
function promote_rule(T::Type{>:Union{Nothing, Missing}}, S::Type)
    R = nonnothingtype(T)
    R >: T && return Any
    T = R
    R = nonmissingtype(T)
    R >: T && return Any
    T = R
    R = promote_type(T, S)
    return Union{R, Nothing, Missing}
end

#@ base/missing.jl:60-66
function promote_rule(T::Type{>:Missing}, S::Type)
    R = nonmissingtype(T)
    R >: T && return Any
    T = R
    R = promote_type(T, S)
    return Union{R, Missing}
end

#@ base/missing.jl:68-68
convert(::Type{T}, x::T) where {T>:Missing} = x

#@ base/missing.jl:69-69
convert(::Type{T}, x::T) where {T>:Union{Missing, Nothing}} = x

#@ base/missing.jl:70-70
convert(::Type{T}, x) where {T>:Missing} = convert(nonmissingtype_checked(T), x)

#@ base/missing.jl:71-71
convert(::Type{T}, x) where {T>:Union{Missing, Nothing}} = convert(nonmissingtype_checked(nonnothingtype_checked(T)), x)

#@ base/missing.jl:89-89
ispositive(::Missing) = missing

#@ base/missing.jl:90-90
isnegative(::Missing) = missing

#@ base/missing.jl:91-91
isapprox(::Missing, ::Missing; kwargs...) = missing

#@ base/missing.jl:92-92
isapprox(::Missing, ::Any; kwargs...) = missing

#@ base/missing.jl:93-93
isapprox(::Any, ::Missing; kwargs...) = missing

#@ base/missing.jl:96-104 made 103
!(::Missing) = missing

#@ base/missing.jl:96-104 made 103
~(::Missing) = missing

#@ base/missing.jl:96-104 made 103
+(::Missing) = missing

#@ base/missing.jl:96-104 made 103
-(::Missing) = missing

#@ base/missing.jl:96-104 made 103
(*)(::Missing) = missing

#@ base/missing.jl:96-104 made 103
(&)(::Missing) = missing

#@ base/missing.jl:96-104 made 103
(|)(::Missing) = missing

#@ base/missing.jl:96-104 made 103
xor(::Missing) = missing

#@ base/missing.jl:96-104 made 103
zero(::Missing) = missing

#@ base/missing.jl:96-104 made 103
one(::Missing) = missing

#@ base/missing.jl:96-104 made 103
oneunit(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isfinite(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isinf(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isodd(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isinteger(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isreal(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isnan(::Missing) = missing

#@ base/missing.jl:96-104 made 103
iszero(::Missing) = missing

#@ base/missing.jl:96-104 made 103
transpose(::Missing) = missing

#@ base/missing.jl:96-104 made 103
adjoint(::Missing) = missing

#@ base/missing.jl:96-104 made 103
float(::Missing) = missing

#@ base/missing.jl:96-104 made 103
complex(::Missing) = missing

#@ base/missing.jl:96-104 made 103
conj(::Missing) = missing

#@ base/missing.jl:96-104 made 103
abs(::Missing) = missing

#@ base/missing.jl:96-104 made 103
abs2(::Missing) = missing

#@ base/missing.jl:96-104 made 103
iseven(::Missing) = missing

#@ base/missing.jl:96-104 made 103
ispow2(::Missing) = missing

#@ base/missing.jl:96-104 made 103
real(::Missing) = missing

#@ base/missing.jl:96-104 made 103
imag(::Missing) = missing

#@ base/missing.jl:96-104 made 103
sign(::Missing) = missing

#@ base/missing.jl:96-104 made 103
inv(::Missing) = missing

#@ base/missing.jl:105-109 made 106
zero(::Type{Any}) = throw(MethodError(zero, (Any,)))

#@ base/missing.jl:105-109 made 107
zero(::Type{Missing}) = missing

#@ base/missing.jl:105-109 made 108
(zero(::Type{T}) where T >: Missing) = zero(nonmissingtype_checked(T))

#@ base/missing.jl:105-109 made 106
one(::Type{Any}) = throw(MethodError(one, (Any,)))

#@ base/missing.jl:105-109 made 107
one(::Type{Missing}) = missing

#@ base/missing.jl:105-109 made 108
(one(::Type{T}) where T >: Missing) = one(nonmissingtype_checked(T))

#@ base/missing.jl:105-109 made 106
oneunit(::Type{Any}) = throw(MethodError(oneunit, (Any,)))

#@ base/missing.jl:105-109 made 107
oneunit(::Type{Missing}) = missing

#@ base/missing.jl:105-109 made 108
(oneunit(::Type{T}) where T >: Missing) = oneunit(nonmissingtype_checked(T))

#@ base/missing.jl:110-113 made 111
float(::Type{Any}) = throw(MethodError(float, (Any,)))

#@ base/missing.jl:110-113 made 112
(float(::Type{T}) where T >: Missing) = Union{float(nonmissingtype(T)), Missing}

#@ base/missing.jl:110-113 made 111
real(::Type{Any}) = throw(MethodError(real, (Any,)))

#@ base/missing.jl:110-113 made 112
(real(::Type{T}) where T >: Missing) = Union{real(nonmissingtype(T)), Missing}

#@ base/missing.jl:110-113 made 111
complex(::Type{Any}) = throw(MethodError(complex, (Any,)))

#@ base/missing.jl:110-113 made 112
(complex(::Type{T}) where T >: Missing) = Union{complex(nonmissingtype(T)), Missing}

#@ base/missing.jl:116-123 made 119
::Missing + ::Missing = missing

#@ base/missing.jl:116-123 made 120
::Missing + ::Number = missing

#@ base/missing.jl:116-123 made 121
::Number + ::Missing = missing

#@ base/missing.jl:116-123 made 119
::Missing - ::Missing = missing

#@ base/missing.jl:116-123 made 120
::Missing - ::Number = missing

#@ base/missing.jl:116-123 made 121
::Number - ::Missing = missing

#@ base/missing.jl:116-123 made 119
::Missing * ::Missing = missing

#@ base/missing.jl:116-123 made 120
::Missing * ::Number = missing

#@ base/missing.jl:116-123 made 121
::Number * ::Missing = missing

#@ base/missing.jl:116-123 made 119
::Missing / ::Missing = missing

#@ base/missing.jl:116-123 made 120
::Missing / ::Number = missing

#@ base/missing.jl:116-123 made 121
::Number / ::Missing = missing

#@ base/missing.jl:116-123 made 119
::Missing ^ ::Missing = missing

#@ base/missing.jl:116-123 made 120
::Missing ^ ::Number = missing

#@ base/missing.jl:116-123 made 121
::Number ^ ::Missing = missing

#@ base/missing.jl:116-123 made 119
mod(::Missing, ::Missing) = missing

#@ base/missing.jl:116-123 made 120
mod(::Missing, ::Number) = missing

#@ base/missing.jl:116-123 made 121
mod(::Number, ::Missing) = missing

#@ base/missing.jl:116-123 made 119
rem(::Missing, ::Missing) = missing

#@ base/missing.jl:116-123 made 120
rem(::Missing, ::Number) = missing

#@ base/missing.jl:116-123 made 121
rem(::Number, ::Missing) = missing

#@ base/missing.jl:125-125
div(::Missing, ::Missing, r::RoundingMode) = missing

#@ base/missing.jl:126-126
div(::Missing, ::Number, r::RoundingMode) = missing

#@ base/missing.jl:127-127
div(::Number, ::Missing, r::RoundingMode) = missing

#@ base/missing.jl:129-136 made 131
min(::Missing, ::Missing) = missing

#@ base/missing.jl:129-136 made 132
min(::Missing, ::Any) = missing

#@ base/missing.jl:129-136 made 133
min(::Any, ::Missing) = missing

#@ base/missing.jl:129-136 made 134
min(::Missing) = missing

#@ base/missing.jl:129-136 made 131
max(::Missing, ::Missing) = missing

#@ base/missing.jl:129-136 made 132
max(::Missing, ::Any) = missing

#@ base/missing.jl:129-136 made 133
max(::Any, ::Missing) = missing

#@ base/missing.jl:129-136 made 134
max(::Missing) = missing

#@ base/missing.jl:129-136 made 131
minmax(::Missing, ::Missing) = (missing, missing)

#@ base/missing.jl:129-136 made 132
minmax(::Missing, ::Any) = (missing, missing)

#@ base/missing.jl:129-136 made 133
minmax(::Any, ::Missing) = (missing, missing)

#@ base/missing.jl:129-136 made 134
minmax(::Missing) = (missing, missing)

#@ base/missing.jl:137-137
clamp(::Missing, lo, hi) = missing

#@ base/missing.jl:139-140
missing_conversion_msg(@nospecialize T) =
    LazyString("cannot convert a missing value to type ", T, ": use Union{", T, ", Missing} instead")

#@ base/missing.jl:144-144
round(::Type{>:Missing}, ::Missing, ::RoundingMode=RoundNearest) = missing

#@ base/missing.jl:145-146
round(::Type{T}, ::Missing, ::RoundingMode=RoundNearest) where {T} =
    throw(MissingException(missing_conversion_msg(T)))

#@ base/missing.jl:147-147
round(::Type{T}, x::Any, r::RoundingMode=RoundNearest) where {T>:Missing} = round(nonmissingtype_checked(T), x, r)

#@ base/missing.jl:149-149
round(::Type{T}, x::Real, r::RoundingMode=RoundNearest) where {T>:Missing} = round(nonmissingtype_checked(T), x, r)

#@ base/missing.jl:150-150
round(::Type{T}, x::Rational{Tr}, r::RoundingMode=RoundNearest) where {T>:Missing,Tr} = round(nonmissingtype_checked(T), x, r)

#@ base/missing.jl:151-151
round(::Type{T}, x::Rational{Bool}, r::RoundingMode=RoundNearest) where {T>:Missing} = round(nonmissingtype_checked(T), x, r)

#@ base/missing.jl:154-154
(^)(::Missing, ::Integer) = missing

#@ base/missing.jl:157-157
(&)(::Missing, ::Missing) = missing

#@ base/missing.jl:158-158
(&)(a::Missing, b::Bool) = ifelse(b, missing, false)

#@ base/missing.jl:159-159
(&)(b::Bool, a::Missing) = ifelse(b, missing, false)

#@ base/missing.jl:160-160
(&)(::Missing, ::Integer) = missing

#@ base/missing.jl:161-161
(&)(::Integer, ::Missing) = missing

#@ base/missing.jl:162-162
(|)(::Missing, ::Missing) = missing

#@ base/missing.jl:163-163
(|)(a::Missing, b::Bool) = ifelse(b, true, missing)

#@ base/missing.jl:164-164
(|)(b::Bool, a::Missing) = ifelse(b, true, missing)

#@ base/missing.jl:165-165
(|)(::Missing, ::Integer) = missing

#@ base/missing.jl:166-166
(|)(::Integer, ::Missing) = missing

#@ base/missing.jl:167-167
xor(::Missing, ::Missing) = missing

# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/number.jl:6-6
convert(::Type{T}, x::T)      where {T<:Number} = x

#@ base/number.jl:7-7
convert(::Type{T}, x::Number) where {T<:Number} = T(x)::T

#@ base/number.jl:22-22
isinteger(x::Integer) = true

#@ base/number.jl:44-44
iszero(x) = x == zero(x) # fallback method

#@ base/number.jl:66-66
isone(x) = x == one(x) # fallback method

#@ base/number.jl:84-84
isfinite(x::Number) = iszero(x - x)

#@ base/number.jl:86-86
size(x::Number) = ()

#@ base/number.jl:87-87
size(x::Number, d::Integer) = d < 1 ? throw(BoundsError()) : 1

#@ base/number.jl:88-88
axes(x::Number) = ()

#@ base/number.jl:89-89
axes(x::Number, d::Integer) = d < 1 ? throw(BoundsError()) : OneTo(1)

#@ base/number.jl:90-90
eltype(::Type{T}) where {T<:Number} = T

#@ base/number.jl:91-91
ndims(x::Number) = 0

#@ base/number.jl:92-92
ndims(::Type{<:Number}) = 0

#@ base/number.jl:93-93
length(x::Number) = 1

#@ base/number.jl:94-94
firstindex(x::Number) = 1

#@ base/number.jl:95-95
firstindex(x::Number, d::Int) = d < 1 ? throw(BoundsError()) : 1

#@ base/number.jl:96-96
lastindex(x::Number) = 1

#@ base/number.jl:97-97
lastindex(x::Number, d::Int) = d < 1 ? throw(BoundsError()) : 1

#@ base/number.jl:98-98
IteratorSize(::Type{<:Number}) = HasShape{0}()

#@ base/number.jl:99-99
keys(::Number) = OneTo(1)

#@ base/number.jl:101-101
getindex(x::Number) = x

#@ base/number.jl:102-106
function getindex(x::Number, i::Integer)
    @inline
    @boundscheck i == 1 || throw(BoundsError(x, i))
    x
end

#@ base/number.jl:107-111
function getindex(x::Number, I::Integer...)
    @inline
    @boundscheck all(isone, I) || throw(BoundsError(x, I))
    x
end

#@ base/number.jl:112-112
get(x::Number, i::Integer, default) = isone(i) ? x : default

#@ base/number.jl:113-113
get(x::Number, ind::Tuple, default) = all(isone, ind) ? x : default

#@ base/number.jl:114-114
get(f::Callable, x::Number, i::Integer) = isone(i) ? x : f()

#@ base/number.jl:115-115
get(f::Callable, x::Number, ind::Tuple) = all(isone, ind) ? x : f()

#@ base/number.jl:117-117
first(x::Number) = x

#@ base/number.jl:118-118
last(x::Number) = x

#@ base/number.jl:119-119
copy(x::Number) = x # some code treats numbers as collection-like

#@ base/number.jl:143-143
signbit(x::Real) = x < 0

#@ base/number.jl:165-165
ispositive(x::Real) = x > 0

#@ base/number.jl:187-187
isnegative(x::Real) = x < 0

#@ base/number.jl:211-211
sign(x::Number) = iszero(x) ? x/abs(oneunit(x)) : x/abs(x)

#@ base/number.jl:212-212
sign(x::Real) = ifelse(x < zero(x), oftype(one(x),-1), ifelse(x > zero(x), one(x), typeof(one(x))(x)))

#@ base/number.jl:213-213
sign(x::Unsigned) = ifelse(x > zero(x), one(x), oftype(one(x),0))

#@ base/number.jl:214-214
abs(x::Real) = ifelse(signbit(x), -x, x)

#@ base/number.jl:238-238
abs2(x::Number) = abs(x)^2

#@ base/number.jl:239-239
abs2(x::Real) = x*x

#@ base/number.jl:255-255
flipsign(x::Real, y::Real) = ifelse(signbit(y), -x, +x) # the + is for type-stability on Bool

#@ base/number.jl:271-271
copysign(x::Real, y::Real) = ifelse(signbit(x)!=signbit(y), -x, +x)

#@ base/number.jl:273-273
conj(x::Real) = x

#@ base/number.jl:274-274
transpose(x::Number) = x

#@ base/number.jl:275-275
adjoint(x::Number) = conj(x)

#@ base/number.jl:276-276
angle(z::Real) = atan(zero(z), z)

#@ base/number.jl:305-305
inv(x::Number) = one(x)/x

#@ base/number.jl:327-327
widemul(x::Number, y::Number) = widen(x)*widen(y)

#@ base/number.jl:329-329
iterate(x::Number) = (x, nothing)

#@ base/number.jl:330-330
iterate(x::Number, ::Any) = nothing

#@ base/number.jl:331-331
isempty(x::Number) = false

#@ base/number.jl:332-332
in(x::Number, y::Number) = x == y

#@ base/number.jl:334-334
map(f, x::Number, ys::Number...) = f(x, ys...)

#@ base/number.jl:363-363
zero(x::Number) = oftype(x,0)

#@ base/number.jl:364-364
zero(::Type{T}) where {T<:Number} = convert(T,0)

#@ base/number.jl:365-365
zero(::Type{Union{}}, slurp...) = Union{}(0)

#@ base/number.jl:405-405
one(::Type{T}) where {T<:Number} = convert(T,1)

#@ base/number.jl:406-406
one(x::T) where {T<:Number} = one(T)

#@ base/number.jl:407-407
one(::Type{Union{}}, slurp...) = Union{}(1)

#@ base/number.jl:430-430
oneunit(x::T) where {T} = T(one(x))

#@ base/number.jl:431-431
oneunit(::Type{T}) where {T} = T(one(T))

#@ base/number.jl:432-432
oneunit(::Type{Union{}}, slurp...) = Union{}(1)

#@ base/number.jl:452-452
big(::Type{T}) where {T<:Number} = typeof(big(zero(T)))

#@ base/number.jl:453-453
big(::Type{Union{}}, slurp...) = Union{}(0)

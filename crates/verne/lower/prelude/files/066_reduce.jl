# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reduce.jl:7-7
abstract type AbstractBroadcasted end

#@ base/reduce.jl:8-8
const AbstractArrayOrBroadcasted = Union{AbstractArray, AbstractBroadcasted}

#@ base/reduce.jl:16-16
add_sum(x, y) = x + y

#@ base/reduce.jl:17-17
add_sum(x::Union{Bool,BitIntegerSmall}, y::Union{Bool,BitIntegerSmall}) = Int(x) + Int(y)

#@ base/reduce.jl:18-18
add_sum(x::BitUnsignedSmall, y::BitUnsignedSmall) = UInt(x) + UInt(y)

#@ base/reduce.jl:19-19
add_sum(x::Real, y::Real)::Real = x + y

#@ base/reduce.jl:27-27
mul_prod(x, y) = x * y

#@ base/reduce.jl:28-28
mul_prod(x::BitSignedSmall, y::BitSignedSmall) = Int(x) * Int(y)

#@ base/reduce.jl:29-29
mul_prod(x::BitUnsignedSmall, y::BitUnsignedSmall) = UInt(x) * UInt(y)

#@ base/reduce.jl:30-30
mul_prod(x::Real, y::Real)::Real = x * y

#@ base/reduce.jl:32-32
and_all(x, y) = (x && y)::Bool

#@ base/reduce.jl:33-33
or_any(x, y) = (x || y)::Bool

#@ base/reduce.jl:35-35
and_all(x::Bool, y::Bool) = (x & y)::Bool

#@ base/reduce.jl:36-36
or_any(x::Bool, y::Bool) = (x | y)::Bool

#@ base/reduce.jl:40-43
function mapfoldl_impl(f::F, op::OP, nt, itr) where {F,OP}
    op′, itr′ = _xfadjoint(BottomRF(op), Generator(f, itr))
    return foldl_impl(op′, nt, itr′)
end

#@ base/reduce.jl:45-49
function foldl_impl(op::OP, nt, itr) where {OP}
    v = _foldl_impl(op, nt, itr)
    v isa _InitialValue && return reduce_empty_iter(op, itr)
    return v
end

#@ base/reduce.jl:51-63
function _foldl_impl(op::OP, init, itr) where {OP}
    # Unroll the loop once to check if the iterator is empty.
    # If init is known, the call to op may be evaluated at compile time
    y = iterate(itr)
    y === nothing && return init
    v = op(init, y[1])
    # Using a for loop is more performant than a while loop (see #56492)
    # This unrolls the loop a second time before entering the body
    for x in Iterators.rest(itr, y[2])
        v = op(v, x)
    end
    return v
end

#@ base/reduce.jl:70-70
struct _InitialValue end

#@ base/reduce.jl:79-81
struct BottomRF{T}
    rf::T
end

#@ base/reduce.jl:83-83
@inline (op::BottomRF)(::_InitialValue, x) = reduce_first(op.rf, x)

#@ base/reduce.jl:84-84
@inline (op::BottomRF)(acc, x) = op.rf(acc, x)

#@ base/reduce.jl:91-96
struct MappingRF{F, T}
    f::F
    rf::T
    MappingRF(f::F, rf::T) where {F,T} = new{F,T}(f, rf)
    MappingRF(::Type{f}, rf::T) where {f,T} = new{Type{f},T}(f, rf)
end

#@ base/reduce.jl:98-98
@inline (op::MappingRF)(acc, x) = op.rf(acc, op.f(x))

#@ base/reduce.jl:105-108
struct FilteringRF{F, T}
    f::F
    rf::T
end

#@ base/reduce.jl:110-110
@inline (op::FilteringRF)(acc, x) = op.f(x) ? op.rf(acc, x) : acc

#@ base/reduce.jl:118-120
struct FlatteningRF{T}
    rf::T
end

#@ base/reduce.jl:122-125
@inline function (op::FlatteningRF)(acc, x)
    op′, itr′ = _xfadjoint(op.rf, x)
    return _foldl_impl(op′, acc, itr′)
end

#@ base/reduce.jl:146-149
function _xfadjoint(op, itr)
    itr′, wrap = _xfadjoint_unwrap(itr)
    wrap(op), itr′
end

#@ base/reduce.jl:151-151
_xfadjoint_unwrap(itr) = itr, identity

#@ base/reduce.jl:152-156
function _xfadjoint_unwrap(itr::Generator)
    itr′, wrap = _xfadjoint_unwrap(itr.iter)
    itr.f === identity && return itr′, wrap
    return itr′, wrap ∘ Fix1(MappingRF, itr.f)
end

#@ base/reduce.jl:157-160
function _xfadjoint_unwrap(itr::Filter)
    itr′, wrap = _xfadjoint_unwrap(itr.itr)
    return itr′, wrap ∘ Fix1(FilteringRF, itr.flt)
end

#@ base/reduce.jl:161-164
function _xfadjoint_unwrap(itr::Flatten)
    itr′, wrap = _xfadjoint_unwrap(itr.it)
    return itr′, wrap ∘ FlatteningRF
end

#@ base/reduce.jl:173-173
mapfoldl(f, op, itr; init=_InitialValue()) = mapfoldl_impl(f, op, init, itr)

#@ base/reduce.jl:196-196
foldl(op, itr; kw...) = mapfoldl(identity, op, itr; kw...)

#@ base/reduce.jl:200-203
function mapfoldr_impl(f, op, nt, itr)
    op′, itr′ = _xfadjoint(BottomRF(FlipArgs(op)), Generator(f, _reverse_iter(itr)))
    return foldl_impl(op′, nt, itr′)
end

#@ base/reduce.jl:206-206
_reverse_iter(itr) = Iterators.reverse(itr)

#@ base/reduce.jl:209-211
struct FlipArgs{F}
    f::F
end

#@ base/reduce.jl:213-213
@inline (f::FlipArgs)(x, y) = f.f(y, x)

#@ base/reduce.jl:306-306
mapreduce(f, op, itr; kw...) = mapfoldl(f, op, itr; kw...)

#@ base/reduce.jl:307-307
mapreduce(f, op, itr, itrs...; kw...) = reduce(op, Generator(f, itr, itrs...); kw...)

#@ base/reduce.jl:311-311
pairwise_blocksize(f, op) = 1024

#@ base/reduce.jl:314-314
pairwise_blocksize(::typeof(abs2), ::typeof(+)) = 4096

#@ base/reduce.jl:318-318
_empty_reduce_error() = throw(ArgumentError("reducing over an empty collection is not allowed; consider supplying `init` to the reducer"))

#@ base/reduce.jl:319-319
reduce_empty(f, T) = _empty_reduce_error()

#@ base/reduce.jl:320-320
mapreduce_empty(f, op, T) = _empty_reduce_error()

#@ base/reduce.jl:321-321
reduce_empty(f, ::Type{Union{}}, splat...) = _empty_reduce_error()

#@ base/reduce.jl:322-322
mapreduce_empty(f, op, ::Type{Union{}}, splat...) = _empty_reduce_error()

#@ base/reduce.jl:342-342
reduce_empty(::typeof(+), ::Type{T}) where {T} = zero(T)

#@ base/reduce.jl:343-343
reduce_empty(::typeof(+), ::Type{Bool}) = zero(Int)

#@ base/reduce.jl:344-344
reduce_empty(::typeof(*), ::Type{T}) where {T} = one(T)

#@ base/reduce.jl:345-345
reduce_empty(::typeof(*), ::Type{<:AbstractChar}) = ""

#@ base/reduce.jl:346-346
reduce_empty(::typeof(&), ::Type{Bool}) = true

#@ base/reduce.jl:347-347
reduce_empty(::typeof(|), ::Type{Bool}) = false

#@ base/reduce.jl:348-348
reduce_empty(::typeof(and_all), ::Type{T}) where {T} = true

#@ base/reduce.jl:349-349
reduce_empty(::typeof(or_any), ::Type{T}) where {T} = false

#@ base/reduce.jl:351-351
reduce_empty(::typeof(add_sum), ::Type{T}) where {T} = reduce_empty(+, T)

#@ base/reduce.jl:352-352
reduce_empty(::typeof(add_sum), ::Type{T}) where {T<:BitSignedSmall}  = zero(Int)

#@ base/reduce.jl:353-353
reduce_empty(::typeof(add_sum), ::Type{T}) where {T<:BitUnsignedSmall} = zero(UInt)

#@ base/reduce.jl:354-354
reduce_empty(::typeof(mul_prod), ::Type{T}) where {T} = reduce_empty(*, T)

#@ base/reduce.jl:355-355
reduce_empty(::typeof(mul_prod), ::Type{T}) where {T<:BitSignedSmall}  = one(Int)

#@ base/reduce.jl:356-356
reduce_empty(::typeof(mul_prod), ::Type{T}) where {T<:BitUnsignedSmall} = one(UInt)

#@ base/reduce.jl:358-358
reduce_empty(op::BottomRF, ::Type{T}) where {T} = reduce_empty(op.rf, T)

#@ base/reduce.jl:359-359
reduce_empty(op::MappingRF, ::Type{T}) where {T} = mapreduce_empty(op.f, op.rf, T)

#@ base/reduce.jl:360-360
reduce_empty(op::FilteringRF, ::Type{T}) where {T} = reduce_empty(op.rf, T)

#@ base/reduce.jl:361-361
reduce_empty(op::FlatteningRF, ::Type{T}) where {T} = reduce_empty(op.rf, eltype(T))

#@ base/reduce.jl:362-362
reduce_empty(op::FlipArgs, ::Type{T}) where {T} = reduce_empty(op.f, T)

#@ base/reduce.jl:371-371
mapreduce_empty(::typeof(identity), op, T) = reduce_empty(op, T)

#@ base/reduce.jl:372-372
mapreduce_empty(::typeof(abs), op, T)      = abs(reduce_empty(op, T))

#@ base/reduce.jl:373-373
mapreduce_empty(::typeof(abs2), op, T)     = abs2(reduce_empty(op, T))

#@ base/reduce.jl:375-375
mapreduce_empty(f::typeof(abs),  ::typeof(max), T) = abs(zero(T))

#@ base/reduce.jl:376-376
mapreduce_empty(f::typeof(abs2), ::typeof(max), T) = abs2(zero(T))

#@ base/reduce.jl:379-380
mapreduce_empty_iter(f::F, op::F2, itr, ItrEltype) where {F,F2} =
    reduce_empty_iter(MappingRF(f, op), itr, ItrEltype)

#@ base/reduce.jl:382-382
@inline reduce_empty_iter(op, itr) = reduce_empty_iter(op, itr, IteratorEltype(itr))

#@ base/reduce.jl:383-383
@inline reduce_empty_iter(op::FlatteningRF, itr) = reduce_empty_iter(op.rf, Iterators.flatten(itr))

#@ base/reduce.jl:384-384
@inline reduce_empty_iter(op, itr, ::HasEltype) = reduce_empty(op, eltype(itr))

#@ base/reduce.jl:391-392
@inline reduce_empty_iter(op, itr::Tuple{Vararg{T}}, ::HasEltype) where {T} =
    reduce_empty(op, @isdefined(T) ? T : Union{})

#@ base/reduce.jl:393-395
reduce_empty_iter(op, itr, ::EltypeUnknown) = throw(ArgumentError("""
    reducing over an empty collection of unknown element type is not allowed.
    You may be able to prevent this error by supplying an `init` value to the reducer."""))

#@ base/reduce.jl:411-411
reduce_first(op, x) = x

#@ base/reduce.jl:412-412
reduce_first(::typeof(+), x::Bool) = Int(x)

#@ base/reduce.jl:413-413
reduce_first(::typeof(*), x::AbstractChar) = string(x)

#@ base/reduce.jl:415-415
reduce_first(::typeof(add_sum), x) = reduce_first(+, x)

#@ base/reduce.jl:416-416
reduce_first(::typeof(add_sum), x::BitSignedSmall)   = Int(x)

#@ base/reduce.jl:417-417
reduce_first(::typeof(add_sum), x::BitUnsignedSmall) = UInt(x)

#@ base/reduce.jl:418-418
reduce_first(::typeof(mul_prod), x) = reduce_first(*, x)

#@ base/reduce.jl:419-419
reduce_first(::typeof(mul_prod), x::BitSignedSmall)   = Int(x)

#@ base/reduce.jl:420-420
reduce_first(::typeof(mul_prod), x::BitUnsignedSmall) = UInt(x)

#@ base/reduce.jl:421-421
reduce_first(::typeof(vcat), x) = vcat(x)

#@ base/reduce.jl:422-422
reduce_first(::typeof(hcat), x) = hcat(x)

#@ base/reduce.jl:423-423
reduce_first(op::FlipArgs, x) = reduce_first(op.f, x)

#@ base/reduce.jl:435-435
mapreduce_first(f, op, x) = reduce_first(op, f(x))

#@ base/reduce.jl:462-462
mapreduce(f, op, a::Number) = mapreduce_first(f, op, a)

#@ base/reduce.jl:501-501
reduce(op, itr; kw...) = mapreduce(identity, op, itr; kw...)

#@ base/reduce.jl:503-503
reduce(op, a::Number) = a  # Do we want this?

#@ base/reduce.jl:546-546
sum(f, a; kw...) = mapreduce(f, add_sum, a; kw...)

#@ base/reduce.jl:575-575
sum(a; kw...) = sum(identity, a; kw...)

#@ base/reduce.jl:576-577
sum(a::AbstractArray{Bool}; kw...) =
    isempty(kw) ? count(a) : reduce(add_sum, a; kw...)

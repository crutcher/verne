# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reduce.jl:7-7
abstract type AbstractBroadcasted end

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

#@ base/reduce.jl:146-149
function _xfadjoint(op, itr)
    itr′, wrap = _xfadjoint_unwrap(itr)
    wrap(op), itr′
end

#@ base/reduce.jl:151-151
_xfadjoint_unwrap(itr) = itr, identity

#@ base/reduce.jl:200-203
function mapfoldr_impl(f, op, nt, itr)
    op′, itr′ = _xfadjoint(BottomRF(FlipArgs(op)), Generator(f, _reverse_iter(itr)))
    return foldl_impl(op′, nt, itr′)
end

#@ base/reduce.jl:206-206
_reverse_iter(itr) = Iterators.reverse(itr)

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

#@ base/reduce.jl:384-384
@inline reduce_empty_iter(op, itr, ::HasEltype) = reduce_empty(op, eltype(itr))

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

#@ base/reduce.jl:435-435
mapreduce_first(f, op, x) = reduce_first(op, f(x))

#@ base/reduce.jl:462-462
mapreduce(f, op, a::Number) = mapreduce_first(f, op, a)

#@ base/reduce.jl:503-503
reduce(op, a::Number) = a  # Do we want this?

#@ base/reduce.jl:819-819
@inline _extrema_rf((min1, max1), (min2, max2)) = (min(min1, min2), max(max1, max2))

#@ base/reduce.jl:854-854
findmax(f, domain) = _findmax(f, domain, :)

#@ base/reduce.jl:856-856
_rf_findmax((fm, im), (fx, ix)) = isless(fm, fx) ? (fx, ix) : (fm, im)

#@ base/reduce.jl:883-883
findmax(itr) = _findmax(itr, :)

#@ base/reduce.jl:884-884
_findmax(a, ::Colon) = findmax(identity, a)

#@ base/reduce.jl:920-920
findmin(f, domain) = _findmin(f, domain, :)

#@ base/reduce.jl:922-922
_rf_findmin((fm, im), (fx, ix)) = isgreater(fm, fx) ? (fx, ix) : (fm, im)

#@ base/reduce.jl:949-949
findmin(itr) = _findmin(itr, :)

#@ base/reduce.jl:950-950
_findmin(a, ::Colon) = findmin(identity, a)

#@ base/reduce.jl:1005-1005
argmax(itr) = findmax(itr)[2]

#@ base/reduce.jl:1063-1063
argmin(itr) = findmin(itr)[2]

#@ base/reduce.jl:1098-1098
_simple_count(pred, itr, init) = sum(_bool(pred), itr; init)

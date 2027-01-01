# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/iterators.jl:58-58
_min_length(a, b, ::IsInfinite, ::IsInfinite) = min(length(a),length(b)) # inherit behaviour, error

#@ base/iterators.jl:59-59
_min_length(a, b, A, ::IsInfinite) = length(a)

#@ base/iterators.jl:60-60
_min_length(a, b, ::IsInfinite, B) = length(b)

#@ base/iterators.jl:61-61
_min_length(a, b, A, B) = min(length(a),length(b))

#@ base/iterators.jl:63-63
_diff_length(a, b, A, ::IsInfinite) = 0

#@ base/iterators.jl:64-64
_diff_length(a, b, ::IsInfinite, ::IsInfinite) = 0

#@ base/iterators.jl:65-65
_diff_length(a, b, ::IsInfinite, B) = length(a) # inherit behaviour, error

#@ base/iterators.jl:66-69
function _diff_length(a, b, A, B)
    m, n = length(a), length(b)
    return m > n ? m - n : zero(n - m)
end

#@ base/iterators.jl:71-71
and_iteratorsize(isz::T, ::T) where {T} = isz

#@ base/iterators.jl:72-72
and_iteratorsize(::HasLength, ::HasShape) = HasLength()

#@ base/iterators.jl:73-73
and_iteratorsize(::HasShape, ::HasLength) = HasLength()

#@ base/iterators.jl:74-74
and_iteratorsize(::HasShape{N}, ::HasShape{N}) where {N} = HasShape{N}()

#@ base/iterators.jl:75-75
and_iteratorsize(::HasShape, ::HasShape) = HasLength()

#@ base/iterators.jl:76-76
and_iteratorsize(a, b) = SizeUnknown()

#@ base/iterators.jl:78-78
and_iteratoreltype(iel::T, ::T) where {T} = iel

#@ base/iterators.jl:79-79
and_iteratoreltype(a, b) = EltypeUnknown()

#@ base/iterators.jl:166-168
struct Enumerate{I}
    itr::I
end

#@ base/iterators.jl:207-207
enumerate(iter) = Enumerate(iter)

#@ base/iterators.jl:209-209
length(e::Enumerate) = length(e.itr)

#@ base/iterators.jl:210-210
size(e::Enumerate) = size(e.itr)

#@ base/iterators.jl:211-216
@propagate_inbounds function iterate(e::Enumerate, state=(1,))
    i, rest = state[1], tail(state)
    n = iterate(e.itr, rest...)
    n === nothing && return n
    (i, n[1]), (i+1, n[2])
end

#@ base/iterators.jl:217-217
last(e::Enumerate) = (length(e.itr), last(e.itr))

#@ base/iterators.jl:219-219
eltype(::Type{Enumerate{I}}) where {I} = TupleOrBottom(Int, eltype(I))

#@ base/iterators.jl:221-221
IteratorSize(::Type{Enumerate{I}}) where {I} = IteratorSize(I)

#@ base/iterators.jl:222-222
IteratorEltype(::Type{Enumerate{I}}) where {I} = IteratorEltype(I)

#@ base/iterators.jl:281-281
pairs(::IndexLinear,    A::AbstractArray) = Pairs(A, LinearIndices(A))

#@ base/iterators.jl:285-285
pairs(tuple::Tuple) = Pairs{Int}(tuple, keys(tuple))

#@ base/iterators.jl:288-288
pairs(A::AbstractVector) = pairs(IndexLinear(), A)

#@ base/iterators.jl:291-291
pairs(::IndexCartesian, A::AbstractArray) = Pairs(A, Base.CartesianIndices(axes(A)))

#@ base/iterators.jl:292-292
pairs(A::AbstractArray)  = pairs(IndexCartesian(), A)

#@ base/iterators.jl:336-338
struct Zip{Is<:Tuple}
    is::Is
end

#@ base/iterators.jl:379-379
zip(a...) = Zip(a)

#@ base/iterators.jl:380-384
function length(z::Zip)
    n = _zip_min_length(z.is)
    n === nothing && throw(ArgumentError("iterator is of undefined length"))
    return n
end

#@ base/iterators.jl:385-393
function _zip_min_length(is)
    i = is[1]
    n = _zip_min_length(tail(is))
    if IteratorSize(i) isa IsInfinite
        return n
    else
        return n === nothing ? length(i) : min(n, length(i))
    end
end

#@ base/iterators.jl:394-394
_zip_min_length(is::Tuple{}) = nothing

#@ base/iterators.jl:401-410
function _zip_lengths_finite_equal(is)
    i = is[1]
    if IteratorSize(i) isa Union{IsInfinite, SizeUnknown}
        return (false, nothing)
    else
        m = length(i)
        b, n = _zip_lengths_finite_equal(tail(is))
        return (b && (n === nothing || n == m), m)
    end
end

#@ base/iterators.jl:411-411
_zip_lengths_finite_equal(is::Tuple{}) = (true, nothing)

#@ base/iterators.jl:412-412
size(z::Zip) = _promote_tuple_shape(Base.map(size, z.is)...)

#@ base/iterators.jl:413-413
axes(z::Zip) = _promote_tuple_shape(Base.map(axes, z.is)...)

#@ base/iterators.jl:414-414
_promote_tuple_shape((a,)::Tuple{OneTo}, (b,)::Tuple{OneTo}) = (intersect(a, b),)

#@ base/iterators.jl:415-415
_promote_tuple_shape((m,)::Tuple{Integer}, (n,)::Tuple{Integer}) = (min(m, n),)

#@ base/iterators.jl:416-416
_promote_tuple_shape(a, b) = promote_shape(a, b)

#@ base/iterators.jl:417-417
_promote_tuple_shape(a, b...) = _promote_tuple_shape(a, _promote_tuple_shape(b...))

#@ base/iterators.jl:418-418
_promote_tuple_shape(a) = a

#@ base/iterators.jl:430-430
@inline isdone(z::Zip) = _zip_any_isdone(z.is, Base.map(_ -> (), z.is))

#@ base/iterators.jl:431-431
@inline isdone(z::Zip, ss) = _zip_any_isdone(z.is, Base.map(tuple, ss))

#@ base/iterators.jl:433-437
@inline function _zip_any_isdone(is::Tuple, ss::Tuple)
    d1 = isdone(is[1], ss[1]...)
    d1 === true && return true
    return d1 | _zip_any_isdone(tail(is), tail(ss))
end

#@ base/iterators.jl:438-438
@inline _zip_any_isdone(::Tuple{}, ::Tuple{}) = false

#@ base/iterators.jl:440-440
@propagate_inbounds iterate(z::Zip) = _zip_iterate_all(z.is, Base.map(_ -> (), z.is))

#@ base/iterators.jl:441-441
@propagate_inbounds iterate(z::Zip, ss) = _zip_iterate_all(z.is, Base.map(tuple, ss))

#@ base/iterators.jl:448-460
@propagate_inbounds function _zip_iterate_all(is, ss)
    d, ds = _zip_isdone(is, ss)
    d && return nothing
    if _zip_all_missing(ds)
        xs = _zip_iterate_in_order(is, ss)
    else
        xs1 = _zip_iterate_unknown(is, ss, ds)
        xs1 === nothing && return nothing
        xs = _zip_iterate_rest(is, ss, xs1)
    end
    xs === nothing && return nothing
    return (Base.map(first, xs), Base.map(last, xs))
end

#@ base/iterators.jl:462-462
_zip_all_missing(ds::Tuple) = ds[1] === missing && _zip_all_missing(tail(ds))

#@ base/iterators.jl:463-463
_zip_all_missing(::Tuple{}) = true

#@ base/iterators.jl:465-471
@propagate_inbounds function _zip_iterate_in_order(is::Tuple, ss::Tuple)
    x = iterate(is[1], ss[1]...)
    x === nothing && return nothing
    y = _zip_iterate_in_order(tail(is), tail(ss))
    y === nothing && return nothing
    return (x, y...)
end

#@ base/iterators.jl:472-472
_zip_iterate_in_order(::Tuple{}, ::Tuple{}) = ()

#@ base/iterators.jl:474-474
struct _ZipSkip end

#@ base/iterators.jl:478-484
@propagate_inbounds function _zip_iterate_unknown(is::Tuple, ss::Tuple, ds::Tuple)
    x = ds[1] === missing ? iterate(is[1], ss[1]...) : _ZipSkip()
    x === nothing && return nothing
    y = _zip_iterate_unknown(tail(is), tail(ss), tail(ds))
    y === nothing && return nothing
    return (x, y)
end

#@ base/iterators.jl:485-485
_zip_iterate_unknown(::Tuple{}, ::Tuple{}, ::Tuple{}) = ()

#@ base/iterators.jl:487-493
@propagate_inbounds function _zip_iterate_rest(is::Tuple, ss::Tuple, xs::Tuple)
    x = xs[1] isa _ZipSkip ? iterate(is[1], ss[1]...) : xs[1]
    x === nothing && return nothing
    y = _zip_iterate_rest(tail(is), tail(ss), xs[2])
    y === nothing && return nothing
    return (x, y...)
end

#@ base/iterators.jl:494-494
_zip_iterate_rest(::Tuple{}, ::Tuple{}, ::Tuple{}) = ()

#@ base/iterators.jl:496-500
function _zip_isdone(is::Tuple, ss::Tuple)
    d = isdone(is[1], ss[1]...)
    d´, ds = _zip_isdone(tail(is), tail(ss))
    return (d === true || d´, (d, ds...))
end

#@ base/iterators.jl:501-501
_zip_isdone(::Tuple{}, ::Tuple{}) = (false, ())

#@ base/iterators.jl:506-506
zip_iteratorsize() = IsInfinite()

#@ base/iterators.jl:507-507
zip_iteratorsize(I) = I

#@ base/iterators.jl:508-508
zip_iteratorsize(a, b) = and_iteratorsize(a,b) # as `and_iteratorsize` but inherit `Union{HasLength,IsInfinite}` of the shorter iterator

#@ base/iterators.jl:509-509
zip_iteratorsize(::HasLength, ::IsInfinite) = HasLength()

#@ base/iterators.jl:510-510
zip_iteratorsize(::HasShape, ::IsInfinite) = HasLength()

#@ base/iterators.jl:511-511
zip_iteratorsize(a::IsInfinite, b) = zip_iteratorsize(b,a)

#@ base/iterators.jl:512-512
zip_iteratorsize(a::IsInfinite, b::IsInfinite) = IsInfinite()

#@ base/iterators.jl:513-513
zip_iteratorsize(a, b, tail...) = zip_iteratorsize(a, zip_iteratorsize(b, tail...))

#@ base/iterators.jl:515-515
zip_iteratoreltype() = HasEltype()

#@ base/iterators.jl:516-516
zip_iteratoreltype(a) = a

#@ base/iterators.jl:517-517
zip_iteratoreltype(a, tail...) = and_iteratoreltype(a, zip_iteratoreltype(tail...))

#@ base/iterators.jl:519-519
last(z::Zip) = nth(z, length(z))

#@ base/iterators.jl:530-533
struct Filter{F,I}
    flt::F
    itr::I
end

#@ base/iterators.jl:578-592
function iterate(f::Filter, state...)
    y = iterate(f.itr, state...)
    while y !== nothing
        v, s = y
        if f.flt(v)
            if y isa Tuple{Any,Any}
                return (v, s) # incorporate type information that may be improved by user-provided `f.flt`
            else
                return y
            end
        end
        y = iterate(f.itr, s)
    end
    nothing
end

#@ base/iterators.jl:594-594
eltype(::Type{Filter{F,I}}) where {F,I} = eltype(I)

#@ base/iterators.jl:595-595
IteratorEltype(::Type{Filter{F,I}}) where {F,I} = IteratorEltype(I)

#@ base/iterators.jl:596-596
IteratorSize(::Type{<:Filter}) = SizeUnknown()

#@ base/iterators.jl:599-599
last(f::Filter) = first(reverse(f))

#@ base/iterators.jl:603-607
struct Accumulate{F,I,T}
    f::F
    itr::I
    init::T
end

#@ base/iterators.jl:643-650
function iterate(itr::Accumulate)
    state = iterate(itr.itr)
    if state === nothing
        return nothing
    end
    val = Base.BottomRF(itr.f)(itr.init, state[1])
    return (val, (val, state[2]))
end

#@ base/iterators.jl:652-659
function iterate(itr::Accumulate, state)
    nxt = iterate(itr.itr, state[2])
    if nxt === nothing
        return nothing
    end
    val = itr.f(state[1], nxt[1])
    return (val, (val, nxt[2]))
end

#@ base/iterators.jl:661-661
length(itr::Accumulate) = length(itr.itr)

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

#@ base/iterators.jl:76-76
and_iteratorsize(a, b) = SizeUnknown()

#@ base/iterators.jl:78-78
and_iteratoreltype(iel::T, ::T) where {T} = iel

#@ base/iterators.jl:79-79
and_iteratoreltype(a, b) = EltypeUnknown()

#@ base/iterators.jl:207-207
enumerate(iter) = Enumerate(iter)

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

#@ base/iterators.jl:379-379
zip(a...) = Zip(a)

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

#@ base/iterators.jl:415-415
_promote_tuple_shape((m,)::Tuple{Integer}, (n,)::Tuple{Integer}) = (min(m, n),)

#@ base/iterators.jl:416-416
_promote_tuple_shape(a, b) = promote_shape(a, b)

#@ base/iterators.jl:417-417
_promote_tuple_shape(a, b...) = _promote_tuple_shape(a, _promote_tuple_shape(b...))

#@ base/iterators.jl:418-418
_promote_tuple_shape(a) = a

#@ base/iterators.jl:433-437
@inline function _zip_any_isdone(is::Tuple, ss::Tuple)
    d1 = isdone(is[1], ss[1]...)
    d1 === true && return true
    return d1 | _zip_any_isdone(tail(is), tail(ss))
end

#@ base/iterators.jl:438-438
@inline _zip_any_isdone(::Tuple{}, ::Tuple{}) = false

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

#@ base/iterators.jl:725-730
function peel(itr)
    y = iterate(itr)
    y === nothing && return y
    val, s = y
    val, rest(itr, s)
end

#@ base/iterators.jl:737-737
rest_iteratorsize(a) = SizeUnknown()

#@ base/iterators.jl:738-738
rest_iteratorsize(::IsInfinite) = IsInfinite()

#@ base/iterators.jl:764-764
countfrom(start::T, step::S) where {T,S} = Count{typeof(start+step),S}(start, step)

#@ base/iterators.jl:765-765
countfrom(start::Number, step::Number)   = Count(promote(start, step)...)

#@ base/iterators.jl:766-766
countfrom(start)                         = Count(start, oneunit(start))

#@ base/iterators.jl:767-767
countfrom()                              = Count(1, 1)

#@ base/iterators.jl:815-815
take(xs, n::Integer) = Take(xs, Int(n))

#@ base/iterators.jl:820-820
take_iteratorsize(a) = HasLength()

#@ base/iterators.jl:821-821
take_iteratorsize(::SizeUnknown) = SizeUnknown()

#@ base/iterators.jl:871-871
drop(xs, n::Integer) = Drop(xs, Int(n))

#@ base/iterators.jl:877-877
drop_iteratorsize(::SizeUnknown) = SizeUnknown()

#@ base/iterators.jl:879-879
drop_iteratorsize(::IsInfinite) = IsInfinite()

#@ base/iterators.jl:928-928
takewhile(pred,xs) = TakeWhile(pred,xs)

#@ base/iterators.jl:976-976
dropwhile(pred,itr) = DropWhile(pred,itr)

#@ base/iterators.jl:1016-1016
findeach(f, it) = (k for (k, v) in pairs(it) if f(v))

#@ base/iterators.jl:1018-1018
findeach(it) = findeach(identity, it)

#@ base/iterators.jl:1058-1058
cycle(xs) = Cycle(xs)

#@ base/iterators.jl:1059-1059
cycle(xs, n::Integer) = flatten(repeated(xs, n))

#@ base/iterators.jl:1083-1083
repeated(x) = Repeated(x)

#@ base/iterators.jl:1111-1111
repeated(x, n::Integer) = take(repeated(x), Int(n))

#@ base/iterators.jl:1148-1148
product(iters...) = ProductIterator(iters)

#@ base/iterators.jl:1154-1154
prod_iteratorsize() = HasShape{0}()

#@ base/iterators.jl:1155-1155
prod_iteratorsize(I) = I

#@ base/iterators.jl:1157-1157
prod_iteratorsize(::HasLength, ::HasLength) = HasShape{2}()

#@ base/iterators.jl:1163-1163
prod_iteratorsize(::IsInfinite, ::IsInfinite) = IsInfinite()

#@ base/iterators.jl:1164-1164
prod_iteratorsize(a, ::IsInfinite) = IsInfinite()

#@ base/iterators.jl:1165-1165
prod_iteratorsize(::IsInfinite, b) = IsInfinite()

#@ base/iterators.jl:1166-1166
prod_iteratorsize(a, b) = SizeUnknown()

#@ base/iterators.jl:1167-1167
prod_iteratorsize(a, b, tail...) = prod_iteratorsize(a, prod_iteratorsize(b, tail...))

#@ base/iterators.jl:1170-1170
_prod_size(::Tuple{}) = ()

#@ base/iterators.jl:1171-1171
_prod_size(t::Tuple) = (_prod_size1(t[1], IteratorSize(t[1]))..., _prod_size(tail(t))...)

#@ base/iterators.jl:1173-1173
_prod_size1(a, ::HasLength) = (length(a),)

#@ base/iterators.jl:1174-1175
_prod_size1(a, A) =
    throw(ArgumentError(LazyString("Cannot compute size for object of type ", typeof(a))))

#@ base/iterators.jl:1178-1178
_prod_indices(::Tuple{}) = ()

#@ base/iterators.jl:1179-1179
_prod_indices(t::Tuple) = (_prod_axes1(t[1], IteratorSize(t[1]))..., _prod_indices(tail(t))...)

#@ base/iterators.jl:1181-1181
_prod_axes1(a, ::HasLength) = (OneTo(length(a)),)

#@ base/iterators.jl:1182-1183
_prod_axes1(a, A) =
    throw(ArgumentError(LazyString("Cannot compute indices for object of type ", typeof(a))))

#@ base/iterators.jl:1198-1198
_prod_eltype(::Type{Tuple{}}) = Tuple{}

#@ base/iterators.jl:1205-1205
@inline _pisdone(::Tuple{}, ::Tuple{}) = true

# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/broadcast.jl:16-16
const broadcast_axes = axes

#@ base/broadcast.jl:194-194
struct AndAnd end

#@ base/broadcast.jl:195-195
const andand = AndAnd()

#@ base/broadcast.jl:196-196
broadcasted(::AndAnd, a, b) = broadcasted((a, b) -> a && b, a, b)

#@ base/broadcast.jl:205-205
struct OrOr end

#@ base/broadcast.jl:206-206
const oror = OrOr()

#@ base/broadcast.jl:207-207
broadcasted(::OrOr, a, b) = broadcasted((a, b) -> a || b, a, b)

#@ base/broadcast.jl:257-257
_eachindex(::IndexCartesian, t::Tuple) = CartesianIndices(t)

#@ base/broadcast.jl:258-258
_eachindex(s::IndexLinear, t::Tuple) = eachindex(s, LinearIndices(t))

#@ base/broadcast.jl:259-259
_eachindex(::IndexLinear, t::Tuple{Any}) = t[1]

#@ base/broadcast.jl:273-273
_maxndims(::Type{Tuple{}}) = 0

#@ base/broadcast.jl:274-274
_maxndims(::Type{Tuple{T}}) where {T} = T <: Tuple ? 1 : Int(ndims(T))::Int

#@ base/broadcast.jl:275-279
function _maxndims(Args::Type{<:Tuple{T,Vararg}}) where {T}
    m = T <: Tuple ? 1 : Int(ndims(T))::Int
    n = _maxndims(Base.tuple_type_tail(Args))
    max(m, n)
end

#@ base/broadcast.jl:299-299
instantiate(x) = x

#@ base/broadcast.jl:366-366
_isflat(args::Tuple) = _isflat(tail(args))

#@ base/broadcast.jl:367-367
_isflat(args::Tuple{}) = true

#@ base/broadcast.jl:370-370
cat_nested_args(::Tuple{}) = ()

#@ base/broadcast.jl:371-371
cat_nested_args(t::Tuple{Any}) = cat_nested(t[1])

#@ base/broadcast.jl:372-372
cat_nested_args(t::Tuple) = (cat_nested(t[1])..., cat_nested_args(tail(t))...)

#@ base/broadcast.jl:373-373
cat_nested(a) = (a,)

#@ base/broadcast.jl:382-382
make_makeargs(args::Tuple) = _make_makeargs(args, 1)[1]

#@ base/broadcast.jl:386-390
@inline function _make_makeargs(args::Tuple, n::Int)
    head, n = _make_makeargs1(args[1], n)
    rest, n = _make_makeargs(tail(args), n)
    (head, rest...), n
end

#@ base/broadcast.jl:391-391
_make_makeargs(::Tuple{}, n::Int) = (), n

#@ base/broadcast.jl:394-394
struct Pick{N} <: Function end

#@ base/broadcast.jl:395-395
(::Pick{N})(@nospecialize(args::Tuple)) where {N} = args[N]

#@ base/broadcast.jl:398-398
@inline _make_makeargs1(_, n::Int) = Pick{n}(), n + 1

#@ base/broadcast.jl:407-407
@inline prepare_args(makeargs::Tuple, @nospecialize(x::Tuple)) = (makeargs[1](x), prepare_args(tail(makeargs), x)...)

#@ base/broadcast.jl:408-408
@inline prepare_args(makeargs::Tuple{Any}, @nospecialize(x::Tuple)) = (makeargs[1](x),)

#@ base/broadcast.jl:409-409
prepare_args(::Tuple{}, ::Tuple) = ()

#@ base/broadcast.jl:429-429
function combine_styles end

#@ base/broadcast.jl:431-431
combine_styles() = DefaultArrayStyle{0}()

#@ base/broadcast.jl:432-432
combine_styles(c) = result_style(BroadcastStyle(typeof(c)))

#@ base/broadcast.jl:437-437
combine_styles(c1, c2) = result_style(combine_styles(c1), combine_styles(c2))

#@ base/broadcast.jl:438-438
@inline combine_styles(c1, c2, cs...) = result_style(combine_styles(c1), combine_styles(c2, cs...))

#@ base/broadcast.jl:456-456
function result_style end

#@ base/broadcast.jl:463-463
result_style(s1, s2) = result_join(s1, s2, BroadcastStyle(s1, s2), BroadcastStyle(s2, s1))

#@ base/broadcast.jl:479-485
@noinline function result_join(::S, ::T, ::U, ::V) where {S,T,U,V}
    error("""
conflicting broadcast rules defined
  Broadcast.BroadcastStyle(::$S, ::$T) = $U()
  Broadcast.BroadcastStyle(::$T, ::$S) = $V()
One of these should be undefined (and thus return Broadcast.Unknown).""")
end

#@ base/broadcast.jl:502-502
@inline combine_axes(A, B...) = broadcast_shape(axes(A), combine_axes(B...))

#@ base/broadcast.jl:503-503
@inline combine_axes(A, B) = broadcast_shape(axes(A), axes(B))

#@ base/broadcast.jl:504-504
combine_axes(A) = axes(A)

#@ base/broadcast.jl:519-519
function broadcast_shape end

#@ base/broadcast.jl:521-521
broadcast_shape(shape::Tuple) = shape

#@ base/broadcast.jl:522-522
broadcast_shape(shape::Tuple, shape1::Tuple, shapes::Tuple...) = broadcast_shape(_bcs(shape, shape1), shapes...)

#@ base/broadcast.jl:524-524
_bcs(::Tuple{}, ::Tuple{}) = ()

#@ base/broadcast.jl:525-525
_bcs(::Tuple{}, newshape::Tuple) = (newshape[1], _bcs((), tail(newshape))...)

#@ base/broadcast.jl:526-526
_bcs(shape::Tuple, ::Tuple{}) = (shape[1], _bcs(tail(shape), ())...)

#@ base/broadcast.jl:527-529
function _bcs(shape::Tuple, newshape::Tuple)
    return (_bcs1(shape[1], newshape[1]), _bcs(tail(shape), tail(newshape))...)
end

#@ base/broadcast.jl:531-531
_bcs1(a::Integer, b::Integer) = a == 1 ? b : (b == 1 ? a : (a == b ? a : throw(DimensionMismatch(LazyString("arrays could not be broadcast to a common size; got a dimension with lengths ", a, " and ", b)))))

#@ base/broadcast.jl:532-532
_bcs1(a::Integer, b) = a == 1 ? b : (first(b) == 1 && last(b) == a ? b : throw(DimensionMismatch(LazyString("arrays could not be broadcast to a common size; got a dimension with lengths ", a, " and ", length(b)))))

#@ base/broadcast.jl:533-533
_bcs1(a, b::Integer) = _bcs1(b, a)

#@ base/broadcast.jl:534-534
_bcs1(a, b) = _bcsm(b, a) ? axistype(b, a) : _bcsm(a, b) ? axistype(a, b) : throw(DimensionMismatch(LazyString("arrays could not be broadcast to a common size: a has axes ", a, " and b has axes ", b)))

#@ base/broadcast.jl:536-536
_bcsm(a, b) = a == b || length(b) == 1

#@ base/broadcast.jl:537-537
_bcsm(a, b::Number) = b == 1

#@ base/broadcast.jl:538-538
_bcsm(a::Number, b::Number) = a == b || b == 1

#@ base/broadcast.jl:542-542
axistype(a::T, b::T) where T = a

#@ base/broadcast.jl:543-543
axistype(a::OneTo, b::OneTo) = OneTo{Int}(a)

#@ base/broadcast.jl:544-544
axistype(a, b) = UnitRange{Int}(a)

#@ base/broadcast.jl:548-548
check_broadcast_shape(shp) = nothing

#@ base/broadcast.jl:549-549
check_broadcast_shape(shp, ::Tuple{}) = nothing

#@ base/broadcast.jl:550-550
check_broadcast_shape(::Tuple{}, ::Tuple{}) = nothing

#@ base/broadcast.jl:551-556
function check_broadcast_shape(::Tuple{}, Ashp::Tuple)
    if any(ax -> length(ax) != 1, Ashp)
        throw(DimensionMismatch("cannot broadcast array to have fewer non-singleton dimensions"))
    end
    nothing
end

#@ base/broadcast.jl:557-560
function check_broadcast_shape(shp, Ashp::Tuple)
    _bcsm(shp[1], Ashp[1]) || throw(DimensionMismatch("array could not be broadcast to match destination"))
    check_broadcast_shape(tail(shp), tail(Ashp))
end

#@ base/broadcast.jl:561-561
@inline check_broadcast_axes(shp, A) = check_broadcast_shape(shp, axes(A))

#@ base/broadcast.jl:563-566
@inline function check_broadcast_axes(shp, A, As...)
    check_broadcast_axes(shp, A)
    check_broadcast_axes(shp, As...)
end

#@ base/broadcast.jl:585-585
Base.@propagate_inbounds newindex(arg, I::CartesianIndex) = to_index(_newindex(axes(arg), I.I))

#@ base/broadcast.jl:586-586
Base.@propagate_inbounds newindex(arg, I::Integer) = to_index(_newindex(axes(arg), (I,)))

#@ base/broadcast.jl:587-587
Base.@propagate_inbounds _newindex(ax::Tuple, I::Tuple) = (ifelse(length(ax[1]) == 1, ax[1][begin], I[1]), _newindex(tail(ax), tail(I))...)

#@ base/broadcast.jl:588-588
Base.@propagate_inbounds _newindex(ax::Tuple{}, I::Tuple) = ()

#@ base/broadcast.jl:589-589
Base.@propagate_inbounds _newindex(ax::Tuple, I::Tuple{}) = (ax[1][begin], _newindex(tail(ax), ())...)

#@ base/broadcast.jl:590-590
Base.@propagate_inbounds _newindex(ax::Tuple{}, I::Tuple{}) = ()

#@ base/broadcast.jl:593-593
@inline newindex(I::CartesianIndex, keep, Idefault) = to_index(_newindex(I.I, keep, Idefault))

#@ base/broadcast.jl:594-594
@inline newindex(I::CartesianIndex{1}, keep, Idefault) = newindex(I.I[1], keep, Idefault)

#@ base/broadcast.jl:595-595
@inline newindex(i::Integer, keep::Tuple, idefault) = CartesianIndex(ifelse(keep[1], Int(i), Int(idefault[1])), idefault[2])

#@ base/broadcast.jl:596-596
@inline newindex(i::Integer, keep::Tuple{Bool}, idefault) = ifelse(keep[1], i, idefault[1])

#@ base/broadcast.jl:597-597
@inline newindex(i::Integer, keep::Tuple{}, idefault) = CartesianIndex()

#@ base/broadcast.jl:598-599
@inline _newindex(I, keep, Idefault) =
    (ifelse(keep[1], I[1], Idefault[1]), _newindex(tail(I), tail(keep), tail(Idefault))...)

#@ base/broadcast.jl:600-600
@inline _newindex(I, keep::Tuple{}, Idefault) = ()  # truncate if keep is shorter than I

#@ base/broadcast.jl:601-601
@inline _newindex(I::Tuple{}, keep, Idefault) = ()  # or I is shorter

#@ base/broadcast.jl:602-602
@inline _newindex(I::Tuple{}, keep::Tuple{}, Idefault) = () # or both

#@ base/broadcast.jl:606-606
@inline newindexer(A) = shapeindexer(axes(A))

#@ base/broadcast.jl:607-607
@inline shapeindexer(ax) = _newindexer(ax)

#@ base/broadcast.jl:608-608
@inline _newindexer(indsA::Tuple{}) = (), ()

#@ base/broadcast.jl:609-613
@inline function _newindexer(indsA::Tuple)
    ind1 = indsA[1]
    keep, Idefault = _newindexer(tail(indsA))
    (Base.length(ind1)::Integer != 1, keep...), (first(ind1), Idefault...)
end

#@ base/broadcast.jl:651-651
Base.@propagate_inbounds _broadcast_getindex(A::Union{Ref,AbstractArray{<:Any,0},Number}, I) = A[] # Scalar-likes can just ignore all indices

#@ base/broadcast.jl:652-652
Base.@propagate_inbounds _broadcast_getindex(::Ref{Type{T}}, I) where {T} = T

#@ base/broadcast.jl:654-654
Base.@propagate_inbounds _broadcast_getindex(A::Tuple{Any}, I) = A[1]

#@ base/broadcast.jl:655-655
Base.@propagate_inbounds _broadcast_getindex(A::Tuple, I) = A[I[1]]

#@ base/broadcast.jl:657-657
Base.@propagate_inbounds _broadcast_getindex(A, I) = A[newindex(A, I)]

#@ base/broadcast.jl:664-668
struct Extruded{T, K, D}
    x::T
    keeps::K    # A tuple of booleans, specifying which indices should be passed normally
    defaults::D # A tuple of integers, specifying the index to use when keeps[i] is false (as defaults[i])
end

#@ base/broadcast.jl:669-669
@inline axes(b::Extruded) = axes(b.x)

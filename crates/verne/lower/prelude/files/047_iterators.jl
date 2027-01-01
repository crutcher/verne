# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/iterators.jl:1202-1202
iterate(::ProductIterator{Tuple{}}, state) = nothing

#@ base/iterators.jl:1204-1204
@inline isdone(P::ProductIterator) = any(isdone, P.iterators)

#@ base/iterators.jl:1205-1205
@inline _pisdone(::Tuple{}, ::Tuple{}) = true

#@ base/iterators.jl:1206-1213
@inline function _pisdone(iters, states)
    iter1 = first(iters)
    done1 = isdone(iter1, first(states)[2]) # check step
    done1 === true || return done1 # false or missing
    done1 = isdone(iter1) # check restart
    done1 === true || return done1 # false or missing
    return _pisdone(tail(iters), tail(states)) # check tail
end

#@ base/iterators.jl:1214-1214
@inline isdone(::ProductIterator{Tuple{}}, states) = true

#@ base/iterators.jl:1215-1215
@inline isdone(P::ProductIterator, states) = _pisdone(P.iterators, states)

#@ base/iterators.jl:1217-1217
@inline _piterate() = ()

#@ base/iterators.jl:1218-1226 signature
function _piterate(iter1, rest...)
    Core._unheld_body()
end

#@ base/iterators.jl:1227-1232
@inline function iterate(P::ProductIterator)
    isdone(P) === true && return nothing
    next = _piterate(P.iterators...)
    next === nothing && return nothing
    return (Base.map(x -> x[1], next), next)
end

#@ base/iterators.jl:1234-1234
@inline _piterate1(::Tuple{}, ::Tuple{}) = nothing

#@ base/iterators.jl:1235-1248
@inline function _piterate1(iters, states)
    iter1 = first(iters)
    state1, restnext... = states
    next = iterate(iter1, state1[2])
    if next === nothing
        isdone(iter1) === true && return nothing
        restnext = _piterate1(tail(iters), restnext)
        restnext === nothing && return nothing
        next = iterate(iter1)
        next === nothing && return nothing
    end
    next = Pair{fieldtype(typeof(state1), 1), typeof(next[2])}(next[1], next[2])
    return (next, restnext...)
end

#@ base/iterators.jl:1249-1254
@inline function iterate(P::ProductIterator, states)
    isdone(P, states) === true && return nothing
    next = _piterate1(P.iterators, states)
    next === nothing && return nothing
    return (Base.map(x -> x[1], next), next)
end

#@ base/iterators.jl:1257-1257
last(p::ProductIterator) = Base.map(last, p.iterators)

#@ base/iterators.jl:1258-1258
intersect(a::ProductIterator, b::ProductIterator) = ProductIterator(intersect.(a.iterators, b.iterators))

#@ base/iterators.jl:1262-1264
struct Flatten{I}
    it::I
end

#@ base/iterators.jl:1292-1292
flatten(itr) = Flatten(itr)

#@ base/iterators.jl:1294-1294
eltype(::Type{Flatten{I}}) where {I} = eltype(eltype(I))

#@ base/iterators.jl:1302-1304
function eltype(::Type{Flatten{I}}) where {I<:NamedTuple}
    afoldl((T, i) -> promote_typejoin(T, eltype(i)), Union{}, fieldtypes(I)...)
end

#@ base/iterators.jl:1306-1306
IteratorEltype(::Type{Flatten{I}}) where {I} = _flatteneltype(I, IteratorEltype(I))

#@ base/iterators.jl:1307-1307
IteratorEltype(::Type{Flatten{Tuple{}}}) = IteratorEltype(Tuple{})

#@ base/iterators.jl:1308-1308
_flatteneltype(I, ::HasEltype) = IteratorEltype(eltype(I))

#@ base/iterators.jl:1309-1309
_flatteneltype(I, et) = EltypeUnknown()

#@ base/iterators.jl:1317-1317
flatten_iteratorsize(a, b) = SizeUnknown()

#@ base/iterators.jl:1319-1319
_flatten_iteratorsize(sz, ::EltypeUnknown, I) = SizeUnknown()

#@ base/iterators.jl:1320-1320
_flatten_iteratorsize(sz, ::HasEltype, I) = flatten_iteratorsize(sz, eltype(I))

#@ base/iterators.jl:1321-1321
_flatten_iteratorsize(sz, ::HasEltype, ::Type{Tuple{}}) = HasLength()

#@ base/iterators.jl:1323-1323
IteratorSize(::Type{Flatten{I}}) where {I} = _flatten_iteratorsize(IteratorSize(I), IteratorEltype(I), I)

#@ base/iterators.jl:1325-1325
flatten_length(f, T::Type{Union{}}) = 0

#@ base/iterators.jl:1326-1326
flatten_length(f, ::Type{Union{}}, slurp...) = throw(MethodError(flatten_length, (f, Union{}, slurp...)))

#@ base/iterators.jl:1330-1330
flatten_length(f, ::Type{<:Number}) = length(f.it)

#@ base/iterators.jl:1331-1332
flatten_length(f, T) = throw(ArgumentError(
    "Iterates of the argument to Flatten are not known to have constant length"))

#@ base/iterators.jl:1333-1333
length(f::Flatten{I}) where {I} = flatten_length(f, eltype(I))

#@ base/iterators.jl:1334-1334
length(f::Flatten{Tuple{}}) = 0

#@ base/iterators.jl:1336-1353
@propagate_inbounds function iterate(fl::Flatten)
    it_result = iterate(fl.it)
    it_result === nothing && return nothing

    inner_iterator, next_outer_state = it_result
    inner_it_result = iterate(inner_iterator)

    while inner_it_result === nothing
        it_result = iterate(fl.it, next_outer_state)
        it_result === nothing && return nothing

        inner_iterator, next_outer_state = it_result
        inner_it_result = iterate(inner_iterator)
    end

    item, next_inner_state = inner_it_result
    return item, (next_outer_state, inner_iterator, next_inner_state)
end

#@ base/iterators.jl:1355-1378
@propagate_inbounds function iterate(fl::Flatten, state)
    next_outer_state, inner_iterator, next_inner_state = state

    # try to advance the inner iterator
    inner_it_result = iterate(inner_iterator, next_inner_state)
    if inner_it_result !== nothing
        item, next_inner_state = inner_it_result
        return item, (next_outer_state, inner_iterator, next_inner_state)
    end

    # advance the outer iterator
    while true
        outer_it_result = iterate(fl.it, next_outer_state)
        outer_it_result === nothing && return nothing

        inner_iterator, next_outer_state = outer_it_result
        inner_it_result = iterate(inner_iterator)

        if inner_it_result !== nothing
            item, next_inner_state = inner_it_result
            return item, (next_outer_state, inner_iterator, next_inner_state)
        end
    end
end

#@ base/iterators.jl:1381-1381
last(f::Flatten) = first(reverse(f))

#@ base/iterators.jl:1422-1422
flatmap(f, c...) = flatten(map(f, c...))

#@ base/iterators.jl:1442-1445
struct PartitionIterator{T}
    c::T
    n::Int
end

#@ base/iterators.jl:1447-1447
PartitionIterator(A::AbstractArray, n::Int) = PartitionIterator(Base.vec(A), n)

#@ base/iterators.jl:1448-1448
PartitionIterator(v::AbstractVector, n::Int) = PartitionIterator{typeof(v)}(v, n)

#@ base/iterators.jl:1450-1450
eltype(::Type{PartitionIterator{T}}) where {T} = Vector{eltype(T)}

#@ base/iterators.jl:1452-1452
eltype(::Type{PartitionIterator{T}}) where {T<:AbstractArray} = AbstractVector{eltype(T)}

#@ base/iterators.jl:1454-1454
eltype(::Type{PartitionIterator{T}}) where {T<:Vector} = Base.SubArray{eltype(T), 1, T, Tuple{UnitRange{Int}}, true}

#@ base/iterators.jl:1456-1456
IteratorEltype(::Type{PartitionIterator{T}}) where {T} = IteratorEltype(T)

#@ base/iterators.jl:1457-1457
IteratorEltype(::Type{PartitionIterator{T}}) where {T<:AbstractArray} = EltypeUnknown()

#@ base/iterators.jl:1458-1458
IteratorEltype(::Type{PartitionIterator{T}}) where {T<:Vector} = IteratorEltype(T)

#@ base/iterators.jl:1460-1460
partition_iteratorsize(::HasShape) = HasLength()

#@ base/iterators.jl:1461-1461
partition_iteratorsize(isz) = isz

#@ base/iterators.jl:1462-1464
function IteratorSize(::Type{PartitionIterator{T}}) where {T}
    partition_iteratorsize(IteratorSize(T))
end

#@ base/iterators.jl:1466-1469
function length(itr::PartitionIterator)
    l = length(itr.c)
    return cld(l, itr.n)
end

#@ base/iterators.jl:1483-1483
struct IterationCutShort; end

#@ base/iterators.jl:1485-1503
function iterate(itr::PartitionIterator, state...)
    # This is necessary to remember whether we cut the
    # last element short. In such cases, we do return that
    # element, but not the next one
    state === (IterationCutShort(),) && return nothing
    v = Vector{eltype(itr.c)}(undef, itr.n)
    i = 0
    y = iterate(itr.c, state...)
    while y !== nothing
        i += 1
        v[i] = y[1]
        if i >= itr.n
            break
        end
        y = iterate(itr.c, y[2])
    end
    i === 0 && return nothing
    return resize!(v, i), y === nothing ? IterationCutShort() : y[2]
end

#@ base/iterators.jl:1590-1590
approx_iter_type(itrT::Type) = _approx_iter_type(itrT, Base._return_type(iterate, Tuple{itrT}))

#@ base/iterators.jl:1593-1597
function doiterate(itr, valstate::Union{Nothing, Tuple{Any, Any}})
    valstate === nothing && return nothing
    _, st = valstate
    return iterate(itr, st)
end

#@ base/iterators.jl:1598-1604
function _approx_iter_type(itrT::Type, vstate::Type)
    vstate <: Union{Nothing, Tuple{Any, Any}} || return Any
    vstate <: Union{} && return Union{}
    itrT <: Union{} && return Union{}
    nextvstate = Base._return_type(doiterate, Tuple{itrT, vstate})
    return (nextvstate <: vstate ? vstate : Any)
end

#@ base/iterators.jl:1660-1660
@propagate_inbounds only(x) = _only(x, iterate)

#@ base/iterators.jl:1662-1672
@propagate_inbounds function _only(x, ::typeof(iterate))
    i = iterate(x)
    @boundscheck if i === nothing
        throw(ArgumentError("Collection is empty, must contain exactly 1 element"))
    end
    (ret, state) = i::NTuple{2,Any}
    @boundscheck if iterate(x, state) !== nothing
        throw(ArgumentError("Collection has multiple elements, must contain exactly 1 element"))
    end
    return ret
end

#@ base/iterators.jl:1674-1679
@inline function _only(x, ::typeof(first))
    @boundscheck if length(x) != 1
        throw(ArgumentError("Collection must contain exactly 1 element"))
    end
    @inbounds first(x)
end

#@ base/iterators.jl:1684-1684
only(x::Tuple{Any}) = x[1]

#@ base/iterators.jl:1685-1687
only(x::Tuple) = throw(
    ArgumentError("Tuple contains $(length(x)) elements, must contain exactly 1 element")
)

#@ base/iterators.jl:1701-1703
struct IterableStatePairs{T}
    x::T
end

# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/iterators.jl:1172-1172
_prod_size1(a, ::HasShape)  = size(a)

#@ base/iterators.jl:1173-1173
_prod_size1(a, ::HasLength) = (length(a),)

#@ base/iterators.jl:1174-1175
_prod_size1(a, A) =
    throw(ArgumentError(LazyString("Cannot compute size for object of type ", typeof(a))))

#@ base/iterators.jl:1177-1177
axes(P::ProductIterator) = _prod_indices(P.iterators)

#@ base/iterators.jl:1178-1178
_prod_indices(::Tuple{}) = ()

#@ base/iterators.jl:1179-1179
_prod_indices(t::Tuple) = (_prod_axes1(t[1], IteratorSize(t[1]))..., _prod_indices(tail(t))...)

#@ base/iterators.jl:1180-1180
_prod_axes1(a, ::HasShape)  = axes(a)

#@ base/iterators.jl:1181-1181
_prod_axes1(a, ::HasLength) = (OneTo(length(a)),)

#@ base/iterators.jl:1182-1183
_prod_axes1(a, A) =
    throw(ArgumentError(LazyString("Cannot compute indices for object of type ", typeof(a))))

#@ base/iterators.jl:1185-1185
ndims(p::ProductIterator) = length(axes(p))

#@ base/iterators.jl:1186-1186
length(P::ProductIterator) = reduce(checked_mul, size(P); init=1)

#@ base/iterators.jl:1188-1188
IteratorEltype(::Type{ProductIterator{Tuple{}}}) = HasEltype()

#@ base/iterators.jl:1189-1189
IteratorEltype(::Type{ProductIterator{Tuple{I}}}) where {I} = IteratorEltype(I)

#@ base/iterators.jl:1191-1195
function IteratorEltype(::Type{ProductIterator{T}}) where {N, T<:Tuple{Vararg{Any, N}}}
    E = ntuple(n -> IteratorEltype(fieldtype(T, n)), N)
    any(I -> I == EltypeUnknown(), E) && return EltypeUnknown()
    return E[end]
end

#@ base/iterators.jl:1197-1197
eltype(::Type{ProductIterator{I}}) where {I} = _prod_eltype(I)

#@ base/iterators.jl:1198-1198
_prod_eltype(::Type{Tuple{}}) = Tuple{}

#@ base/iterators.jl:1199-1199
_prod_eltype(::Type{I}) where {N, I<:Tuple{Vararg{Any, N}}} = TupleOrBottom(ntuple(n -> eltype(fieldtype(I, n)), N)...)

#@ base/iterators.jl:1201-1201
iterate(::ProductIterator{Tuple{}}) = (), true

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

#@ base/iterators.jl:1218-1226
@inline function _piterate(iter1, rest...)
    next = iterate(iter1)
    next === nothing && return nothing
    restnext = _piterate(rest...)
    restnext === nothing && return nothing
    VS = @default_eltype(iter1)
    next = Pair{VS, typeof(next[2])}(next[1], next[2])
    return (next, restnext...)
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

#@ base/iterators.jl:1299-1301
function eltype(::Type{Flatten{I}}) where {N, I<:Tuple{Vararg{Any, N}}}
    afoldl((T, i) -> promote_typejoin(T, eltype(i)), Union{}, ntuple(n -> fieldtype(I, n), N)...)
end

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

#@ base/iterators.jl:1311-1311
flatten_iteratorsize(::Union{HasShape, HasLength}, ::Type{Union{}}) = HasLength() # length==0

#@ base/iterators.jl:1312-1313
flatten_iteratorsize(sz::Union{HasShape, HasLength}, ::Type{Union{}}, slurp...) =
    throw(MethodError(flatten_iteratorsize, (sz, Union{}, slurp...)))

#@ base/iterators.jl:1314-1314
flatten_iteratorsize(::Union{HasShape, HasLength}, ::Type{<:NTuple{N,Any}}) where {N} = HasLength()

#@ base/iterators.jl:1315-1315
flatten_iteratorsize(::Union{HasShape, HasLength}, ::Type{<:Tuple}) = SizeUnknown()

#@ base/iterators.jl:1316-1316
flatten_iteratorsize(::Union{HasShape, HasLength}, ::Type{<:Number}) = HasLength()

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

#@ base/iterators.jl:1327-1329
function flatten_length(f, T::Type{<:NTuple{N,Any}}) where {N}
    return checked_mul(N, length(f.it))
end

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

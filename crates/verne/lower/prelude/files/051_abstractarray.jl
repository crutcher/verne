# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarray.jl:1164-1187
function copyto!(B::AbstractVecOrMat{R}, ir_dest::AbstractRange{Int}, jr_dest::AbstractRange{Int},
               A::AbstractVecOrMat{S}, ir_src::AbstractRange{Int}, jr_src::AbstractRange{Int}) where {R,S}
    if length(ir_dest) != length(ir_src)
        throw(ArgumentError(LazyString("source and destination must have same size (got ",
            length(ir_src)," and ",length(ir_dest),")")))
    end
    if length(jr_dest) != length(jr_src)
        throw(ArgumentError(LazyString("source and destination must have same size (got ",
            length(jr_src)," and ",length(jr_dest),")")))
    end
    @boundscheck checkbounds(B, ir_dest, jr_dest)
    @boundscheck checkbounds(A, ir_src, jr_src)
    A′ = unalias(B, A)
    jdest = first(jr_dest)
    for jsrc in jr_src
        idest = first(ir_dest)
        for isrc in ir_src
            @inbounds B[idest,jdest] = A′[isrc,jsrc]
            idest += step(ir_dest)
        end
        jdest += step(jr_dest)
    end
    return B
end

#@ base/abstractarray.jl:1189-1189
@noinline _checkaxs(axd, axs) = axd == axs || throw(DimensionMismatch("axes must agree, got $axd and $axs"))

#@ base/abstractarray.jl:1191-1194
function copyto_axcheck!(dest, src)
    _checkaxs(axes(dest), axes(src))
    copyto!(dest, src)
end

#@ base/abstractarray.jl:1216-1219
function copymutable(a::AbstractArray)
    @_propagate_inbounds_meta
    copyto!(similar(a), a)
end

#@ base/abstractarray.jl:1220-1220
copymutable(itr) = collect(itr)

#@ base/abstractarray.jl:1221-1221
copymutable(a::Array) = copy(a)

#@ base/abstractarray.jl:1223-1223
zero(x::AbstractArray{T}) where {T<:Number} = fill!(similar(x, typeof(zero(T))), zero(T))

#@ base/abstractarray.jl:1224-1224
zero(x::AbstractArray{S}) where {S<:Union{Missing, Number}} = fill!(similar(x, typeof(zero(S))), zero(S))

#@ base/abstractarray.jl:1225-1225
zero(x::AbstractArray) = map(zero, x)

#@ base/abstractarray.jl:1227-1239
function _one(unit::T, mat::AbstractMatrix) where {T}
    (rows, cols) = axes(mat)
    (length(rows) == length(cols)) ||
      throw(DimensionMismatch("multiplicative identity defined only for square matrices"))
    zer = zero(unit)::T
    require_one_based_indexing(mat)
    I = similar(mat, T)
    fill!(I, zer)
    for i ∈ rows
        I[i, i] = unit
    end
    I
end

#@ base/abstractarray.jl:1241-1241
one(x::AbstractMatrix{T}) where {T} = _one(one(T), x)

#@ base/abstractarray.jl:1242-1242
oneunit(x::AbstractMatrix{T}) where {T} = _one(oneunit(T), x)

#@ base/abstractarray.jl:1250-1250
iterate_starting_state(A) = iterate_starting_state(A, IndexStyle(A))

#@ base/abstractarray.jl:1251-1251
iterate_starting_state(A, ::IndexLinear) = firstindex(A)

#@ base/abstractarray.jl:1252-1252
iterate_starting_state(A, ::IndexStyle) = (eachindex(A),)

#@ base/abstractarray.jl:1255-1255
@inline iterate(A::AbstractArray, state = iterate_starting_state(A)) = _iterate_abstractarray(A, state)

#@ base/abstractarray.jl:1256-1260
@inline function _iterate_abstractarray(A::AbstractArray, state::Tuple)
    y = iterate(state...)::Union{Nothing,Tuple}
    y === nothing && return nothing
    A[y[1]], (state[1], tail(y)...)
end

#@ base/abstractarray.jl:1261-1264
@inline function _iterate_abstractarray(A::AbstractArray, state::Integer)
    checkbounds(Bool, A, state) || return nothing
    A[state], state + one(state)
end

#@ base/abstractarray.jl:1267-1267
isempty(a::AbstractArray) = (length(a) == 0)

#@ base/abstractarray.jl:1272-1272
map(::Type{T}, r::StepRange) where {T<:Real} = T(r.start):T(r.step):T(last(r))

#@ base/abstractarray.jl:1273-1273
map(::Type{T}, r::UnitRange) where {T<:Real} = T(r.start):T(last(r))

#@ base/abstractarray.jl:1274-1274
map(::Type{T}, r::StepRangeLen) where {T<:AbstractFloat} = convert(StepRangeLen{T}, r)

#@ base/abstractarray.jl:1275-1277
function map(::Type{T}, r::LinRange) where T<:AbstractFloat
    LinRange(T(r.start), T(r.stop), length(r))
end

#@ base/abstractarray.jl:1284-1284
pointer(x::AbstractArray{T}) where {T} = unsafe_convert(Ptr{T}, cconvert(Ptr{T}, x))

#@ base/abstractarray.jl:1285-1288
function pointer(x::AbstractArray{T}, i::Integer) where T
    @inline
    pointer(x) + Int(_memory_offset(x, i))::Int
end

#@ base/abstractarray.jl:1291-1291
_memory_offset(x::DenseArray, I::Vararg{Any,N}) where {N} = (_to_linear_index(x, I...) - first(LinearIndices(x)))*elsize(x)

#@ base/abstractarray.jl:1292-1295
function _memory_offset(x::AbstractArray, I::Vararg{Any,N}) where {N}
    J = _to_subscript_indices(x, I...)
    return sum(map((i, s, o)->s*(i-o), J, strides(x), Tuple(first(CartesianIndices(x)))))*elsize(x)
end

#@ base/abstractarray.jl:1368-1372
function getindex(A::AbstractArray, I...)
    @_propagate_inbounds_meta
    error_if_canonical_getindex(IndexStyle(A), A, I...)
    _getindex(IndexStyle(A), A, to_indices(A, I)...)
end

#@ base/abstractarray.jl:1374-1374
@propagate_inbounds getindex(A::Array, i1::Integer, I::Integer...) = A[to_indices(A, (i1, I...))...]

#@ base/abstractarray.jl:1376-1376
@inline unsafe_getindex(A::AbstractArray, I...) = @inbounds getindex(A, I...)

#@ base/abstractarray.jl:1378-1382
struct CanonicalIndexError <: Exception
    func::String
    type::Any
    CanonicalIndexError(func::String, @nospecialize(type)) = new(func, type)
end

#@ base/abstractarray.jl:1384-1385
error_if_canonical_getindex(::IndexLinear, A::AbstractArray, ::Int) =
    throw(CanonicalIndexError("getindex", typeof(A)))

#@ base/abstractarray.jl:1386-1387
error_if_canonical_getindex(::IndexCartesian, A::AbstractArray{T,N}, ::Vararg{Int,N}) where {T,N} =
    throw(CanonicalIndexError("getindex", typeof(A)))

#@ base/abstractarray.jl:1388-1388
error_if_canonical_getindex(::IndexStyle, ::AbstractArray, ::Any...) = nothing

#@ base/abstractarray.jl:1391-1392
_getindex(::IndexStyle, A::AbstractArray, I...) =
    error("getindex for $(typeof(A)) with types $(typeof(I)) is not supported")

#@ base/abstractarray.jl:1395-1395
_getindex(::IndexLinear, A::AbstractVector, i::Int) = (@_propagate_inbounds_meta; getindex(A, i))  # ambiguity resolution in case packages specialize this (to be avoided if at all possible, but see Interpolations.jl)

#@ base/abstractarray.jl:1396-1396
_getindex(::IndexLinear, A::AbstractArray, i::Int) = (@_propagate_inbounds_meta; getindex(A, i))

#@ base/abstractarray.jl:1397-1402
function _getindex(::IndexLinear, A::AbstractArray, I::Vararg{Int,M}) where M
    @inline
    @boundscheck checkbounds(A, I...) # generally _to_linear_index requires bounds checking
    @inbounds r = getindex(A, _to_linear_index(A, I...))
    r
end

#@ base/abstractarray.jl:1403-1403
_to_linear_index(A::AbstractArray, i::Integer) = i

#@ base/abstractarray.jl:1404-1404
_to_linear_index(A::AbstractVector, i::Integer, I::Integer...) = i

#@ base/abstractarray.jl:1405-1405
_to_linear_index(A::AbstractArray) = first(LinearIndices(A))

#@ base/abstractarray.jl:1406-1406
_to_linear_index(A::AbstractArray, I::Integer...) = (@inline; _sub2ind(A, I...))

#@ base/abstractarray.jl:1409-1414
function _getindex(::IndexCartesian, A::AbstractArray, I::Vararg{Int,M}) where M
    @inline
    @boundscheck checkbounds(A, I...) # generally _to_subscript_indices requires bounds checking
    @inbounds r = getindex(A, _to_subscript_indices(A, I...)...)
    r
end

#@ base/abstractarray.jl:1415-1418
function _getindex(::IndexCartesian, A::AbstractArray{T,N}, I::Vararg{Int, N}) where {T,N}
    @_propagate_inbounds_meta
    getindex(A, I...)
end

#@ base/abstractarray.jl:1419-1419
_to_subscript_indices(A::AbstractArray, i::Integer) = (@inline; _unsafe_ind2sub(A, i))

#@ base/abstractarray.jl:1420-1420
_to_subscript_indices(A::AbstractArray{T,N}) where {T,N} = (@inline; map(first, axes(A)))

#@ base/abstractarray.jl:1421-1421
_to_subscript_indices(A::AbstractArray{T,0}) where {T} = ()

#@ base/abstractarray.jl:1422-1422
_to_subscript_indices(A::AbstractArray{T,0}, i::Integer) where {T} = ()

#@ base/abstractarray.jl:1423-1423
_to_subscript_indices(A::AbstractArray{T,0}, I::Integer...) where {T} = ()

#@ base/abstractarray.jl:1424-1428
function _to_subscript_indices(A::AbstractArray{T,N}, I::Integer...) where {T,N}
    @inline
    J, Jrem = IteratorsMD.split(I, Val(N))
    _to_subscript_indices(A, J, Jrem)
end

#@ base/abstractarray.jl:1429-1430
_to_subscript_indices(A::AbstractArray, J::Tuple, Jrem::Tuple{}) =
    __to_subscript_indices(A, axes(A), J, Jrem)

#@ base/abstractarray.jl:1431-1435
function __to_subscript_indices(A::AbstractArray,
        ::Tuple{AbstractUnitRange,Vararg{AbstractUnitRange}}, J::Tuple, Jrem::Tuple{})
    @inline
    (J..., map(first, tail(_remaining_size(J, axes(A))))...)
end

#@ base/abstractarray.jl:1436-1436
_to_subscript_indices(A, J::Tuple, Jrem::Tuple) = J # already bounds-checked, safe to drop

#@ base/abstractarray.jl:1437-1437
_to_subscript_indices(A::AbstractArray{T,N}, I::Vararg{Int,N}) where {T,N} = I

#@ base/abstractarray.jl:1438-1438
_remaining_size(::Tuple{Any}, t::Tuple) = t

#@ base/abstractarray.jl:1439-1439
_remaining_size(h::Tuple, t::Tuple) = (@inline; _remaining_size(tail(h), tail(t)))

#@ base/abstractarray.jl:1440-1440
_unsafe_ind2sub(::Tuple{}, i) = () # _ind2sub may throw(BoundsError()) in this case

#@ base/abstractarray.jl:1441-1441
_unsafe_ind2sub(sz, i) = (@inline; _ind2sub(sz, i))

#@ base/abstractarray.jl:1469-1473
function setindex!(A::AbstractArray, v, I...)
    @_propagate_inbounds_meta
    error_if_canonical_setindex(IndexStyle(A), A, I...)
    _setindex!(IndexStyle(A), A, v, to_indices(A, I)...)
end

#@ base/abstractarray.jl:1474-1478
function unsafe_setindex!(A::AbstractArray, v, I...)
    @inline
    @inbounds r = setindex!(A, v, I...)
    r
end

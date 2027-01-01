# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/multidimensional.jl:633-640
    function Base.collect(inds::CartesianIndices)
        dest = Array{eltype(inds), ndims(inds)}(undef, size(inds))
        i = 0
        @inbounds for a in inds
            dest[i+=1] = a
        end
        dest
    end

#@ base/multidimensional.jl:643-644
    Base.intersect(a::CartesianIndices{N}, b::CartesianIndices{N}) where N =
        CartesianIndices(intersect.(a.indices, b.indices))

#@ base/multidimensional.jl:645-646
    Base.issubset(a::CartesianIndices{N}, b::CartesianIndices{N}) where N =
        isempty(a) || all(map(issubset, a.indices, b.indices))

#@ base/multidimensional.jl:651-651
    eltype(::Type{PartitionIterator{T}}) where {T<:ReshapedArray} = SubArray{eltype(T), 1, T, Tuple{UnitRange{Int}}, false}

#@ base/multidimensional.jl:654-654
    eltype(::Type{PartitionIterator{T}}) where {T<:OneTo} = UnitRange{eltype(T)}

#@ base/multidimensional.jl:655-655
    eltype(::Type{PartitionIterator{T}}) where {T<:Union{UnitRange, StepRange, StepRangeLen, LinRange}} = T

#@ base/multidimensional.jl:722-752 made 734
function getindex_atomic(mem::GenericMemory, order::Symbol, i::Union{Integer, CartesianIndex}...)
    return getindex_atomic(mem::GenericMemory, order::Symbol, CartesianIndex(to_indices(mem::GenericMemory, i)))
end

#@ base/multidimensional.jl:722-752 made 738
function getindex_atomic(mem::GenericMemory, order::Symbol, i::CartesianIndex)
    return getindex_atomic(mem::GenericMemory, order::Symbol, Tuple(i)...)
end

#@ base/multidimensional.jl:722-752 made 742
function getindex_atomic(mem::GenericMemory, order::Symbol, i::Integer...)
    idcs = to_indices(mem::GenericMemory, i)
    S = IndexStyle(mem::GenericMemory)
    if S isa IndexLinear
        return getindex_atomic(mem::GenericMemory, order::Symbol, _to_linear_index(mem::GenericMemory, idcs...))
    else
        return getindex_atomic(mem::GenericMemory, order::Symbol, _to_subscript_indices(mem::GenericMemory, idcs...))
    end
end

#@ base/multidimensional.jl:722-752 made 734
function setindex_atomic!(mem::GenericMemory, order::Symbol, val, i::Union{Integer, CartesianIndex}...)
    return setindex_atomic!(mem::GenericMemory, order::Symbol, val, CartesianIndex(to_indices(mem::GenericMemory, i)))
end

#@ base/multidimensional.jl:722-752 made 738
function setindex_atomic!(mem::GenericMemory, order::Symbol, val, i::CartesianIndex)
    return setindex_atomic!(mem::GenericMemory, order::Symbol, val, Tuple(i)...)
end

#@ base/multidimensional.jl:722-752 made 742
function setindex_atomic!(mem::GenericMemory, order::Symbol, val, i::Integer...)
    idcs = to_indices(mem::GenericMemory, i)
    S = IndexStyle(mem::GenericMemory)
    if S isa IndexLinear
        return setindex_atomic!(mem::GenericMemory, order::Symbol, val, _to_linear_index(mem::GenericMemory, idcs...))
    else
        return setindex_atomic!(mem::GenericMemory, order::Symbol, val, _to_subscript_indices(mem::GenericMemory, idcs...))
    end
end

#@ base/multidimensional.jl:722-752 made 734
function setindexonce_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, val, i::Union{Integer, CartesianIndex}...)
    return setindexonce_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, val, CartesianIndex(to_indices(mem::GenericMemory, i)))
end

#@ base/multidimensional.jl:722-752 made 738
function setindexonce_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, val, i::CartesianIndex)
    return setindexonce_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, val, Tuple(i)...)
end

#@ base/multidimensional.jl:722-752 made 742
function setindexonce_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, val, i::Integer...)
    idcs = to_indices(mem::GenericMemory, i)
    S = IndexStyle(mem::GenericMemory)
    if S isa IndexLinear
        return setindexonce_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, val, _to_linear_index(mem::GenericMemory, idcs...))
    else
        return setindexonce_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, val, _to_subscript_indices(mem::GenericMemory, idcs...))
    end
end

#@ base/multidimensional.jl:722-752 made 734
function modifyindex_atomic!(mem::GenericMemory, order::Symbol, op, val, i::Union{Integer, CartesianIndex}...)
    return modifyindex_atomic!(mem::GenericMemory, order::Symbol, op, val, CartesianIndex(to_indices(mem::GenericMemory, i)))
end

#@ base/multidimensional.jl:722-752 made 738
function modifyindex_atomic!(mem::GenericMemory, order::Symbol, op, val, i::CartesianIndex)
    return modifyindex_atomic!(mem::GenericMemory, order::Symbol, op, val, Tuple(i)...)
end

#@ base/multidimensional.jl:722-752 made 742
function modifyindex_atomic!(mem::GenericMemory, order::Symbol, op, val, i::Integer...)
    idcs = to_indices(mem::GenericMemory, i)
    S = IndexStyle(mem::GenericMemory)
    if S isa IndexLinear
        return modifyindex_atomic!(mem::GenericMemory, order::Symbol, op, val, _to_linear_index(mem::GenericMemory, idcs...))
    else
        return modifyindex_atomic!(mem::GenericMemory, order::Symbol, op, val, _to_subscript_indices(mem::GenericMemory, idcs...))
    end
end

#@ base/multidimensional.jl:722-752 made 734
function swapindex_atomic!(mem::GenericMemory, order::Symbol, val, i::Union{Integer, CartesianIndex}...)
    return swapindex_atomic!(mem::GenericMemory, order::Symbol, val, CartesianIndex(to_indices(mem::GenericMemory, i)))
end

#@ base/multidimensional.jl:722-752 made 738
function swapindex_atomic!(mem::GenericMemory, order::Symbol, val, i::CartesianIndex)
    return swapindex_atomic!(mem::GenericMemory, order::Symbol, val, Tuple(i)...)
end

#@ base/multidimensional.jl:722-752 made 742
function swapindex_atomic!(mem::GenericMemory, order::Symbol, val, i::Integer...)
    idcs = to_indices(mem::GenericMemory, i)
    S = IndexStyle(mem::GenericMemory)
    if S isa IndexLinear
        return swapindex_atomic!(mem::GenericMemory, order::Symbol, val, _to_linear_index(mem::GenericMemory, idcs...))
    else
        return swapindex_atomic!(mem::GenericMemory, order::Symbol, val, _to_subscript_indices(mem::GenericMemory, idcs...))
    end
end

#@ base/multidimensional.jl:722-752 made 734
function replaceindex_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, expected, desired, i::Union{Integer, CartesianIndex}...)
    return replaceindex_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, expected, desired, CartesianIndex(to_indices(mem::GenericMemory, i)))
end

#@ base/multidimensional.jl:722-752 made 738
function replaceindex_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, expected, desired, i::CartesianIndex)
    return replaceindex_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, expected, desired, Tuple(i)...)
end

#@ base/multidimensional.jl:722-752 made 742
function replaceindex_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, expected, desired, i::Integer...)
    idcs = to_indices(mem::GenericMemory, i)
    S = IndexStyle(mem::GenericMemory)
    if S isa IndexLinear
        return replaceindex_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, expected, desired, _to_linear_index(mem::GenericMemory, idcs...))
    else
        return replaceindex_atomic!(mem::GenericMemory, success_order::Symbol, fail_order::Symbol, expected, desired, _to_subscript_indices(mem::GenericMemory, idcs...))
    end
end

#@ base/multidimensional.jl:756-757
@inline checkbounds(::Type{Bool}, A::AbstractArray, i::CartesianIndex) =
    checkbounds_indices(Bool, axes(A), (i,))

#@ base/multidimensional.jl:759-762
@inline function checkbounds_indices(::Type{Bool}, inds::Tuple, I::Tuple{CartesianIndex,Vararg})
    inds1, rest = IteratorsMD.split(inds, Val(length(I[1])))
    checkindex(Bool, inds1, I[1]) && checkbounds_indices(Bool, rest, tail(I))
end

#@ base/multidimensional.jl:763-764
@inline checkindex(::Type{Bool}, inds::Tuple, I::CartesianIndex) =
    checkbounds_indices(Bool, inds, I.I)

#@ base/multidimensional.jl:765-766
@inline checkindex(::Type{Bool}, inds::Tuple, i::AbstractRange{<:CartesianIndex}) =
    isempty(i) | (checkindex(Bool, inds, first(i)) && checkindex(Bool, inds, last(i)))

#@ base/multidimensional.jl:771-772
@propagate_inbounds getindex(A::Array, i1::Union{Integer, CartesianIndex}, I::Union{Integer, CartesianIndex}...) =
    A[to_indices(A, (i1, I...))...]

#@ base/multidimensional.jl:773-774
@propagate_inbounds setindex!(A::Array, v, i1::Union{Integer, CartesianIndex}, I::Union{Integer, CartesianIndex}...) =
    (A[to_indices(A, (i1, I...))...] = v; A)

#@ base/multidimensional.jl:778-779
@inline checkbounds(::Type{Bool}, A::AbstractArray, i::AbstractArray{CartesianIndex{N}}) where {N} =
    checkbounds_indices(Bool, axes(A), (i,))

#@ base/multidimensional.jl:781-784
@inline function checkbounds_indices(::Type{Bool}, inds::Tuple, I::Tuple{AbstractArray{CartesianIndex{N}},Vararg}) where N
    inds1, rest = IteratorsMD.split(inds, Val(N))
    checkindex(Bool, inds1, I[1]) && checkbounds_indices(Bool, rest, tail(I))
end

#@ base/multidimensional.jl:785-786
@inline checkindex(::Type{Bool}, inds::Tuple, I::CartesianIndices) =
    checkbounds_indices(Bool, inds, I.indices)

#@ base/multidimensional.jl:791-791
@inline index_ndims(i1, I...) = (true, index_ndims(I...)...)

#@ base/multidimensional.jl:792-794
@inline function index_ndims(i1::CartesianIndex, I...)
    (map(Returns(true), i1.I)..., index_ndims(I...)...)
end

#@ base/multidimensional.jl:795-797
@inline function index_ndims(i1::AbstractArray{CartesianIndex{N}}, I...) where N
    (ntuple(Returns(true), Val(N))..., index_ndims(I...)...)
end

# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/slicearray.jl:9-9
abstract type AbstractSlices{T,N} <: AbstractArray{T,N} end

#@ base/slicearray.jl:39-39
unitaxis(::AbstractArray) = Base.OneTo(1)

#@ base/slicearray.jl:54-54
_slice_check_dims() = nothing

#@ base/slicearray.jl:55-59
function _slice_check_dims(dim, dims...)
    1 <= dim || throw(DimensionMismatch("Invalid dimension $dim"))
    dim in dims && throw(DimensionMismatch("Dimensions $dims are not unique"))
    _slice_check_dims(dims...)
end

#@ base/slicearray.jl:61-80
@constprop :aggressive function _eachslice(A::AbstractArray{T,N}, dims::NTuple{M,Integer}, drop::Bool) where {T,N,M}
    _slice_check_dims(dims...)
    N_ = foldl(max, dims; init=N)

    if drop
        # if N = 4, dims = (3,1) then
        # axes = (axes(A,3), axes(A,1))
        # slicemap = (2, :, 1, :)
        ax = map(dim -> axes(A,dim), dims)
        slicemap = ntuple(dim -> something(findfirst(isequal(dim), dims), (:)),  N_)
        return Slices(A, slicemap, ax)
    else
        # if N = 4, dims = (3,1) then
        # axes = (axes(A,1), OneTo(1), axes(A,3), OneTo(1))
        # slicemap = (1, :, 3, :)
        ax = ntuple(dim -> dim in dims ? axes(A,dim) : unitaxis(A), N_)
        slicemap = ntuple(dim -> dim in dims ? dim : (:), N_)
        return Slices(A, slicemap, ax)
    end
end

#@ base/slicearray.jl:81-83
@inline function _eachslice(A::AbstractArray, dim::Integer, drop::Bool)
    _eachslice(A, (dim,), drop)
end

#@ base/slicearray.jl:135-137
@inline function eachslice(A; dims, drop=true)
    _eachslice(A, dims, drop)
end

#@ base/slicearray.jl:174-174
eachrow(A::AbstractMatrix) = _eachslice(A, (1,), true)

#@ base/slicearray.jl:175-175
eachrow(A::AbstractVector) = eachrow(reshape(A, size(A,1), 1))

#@ base/slicearray.jl:212-212
eachcol(A::AbstractMatrix) = _eachslice(A, (2,), true)

#@ base/slicearray.jl:213-213
eachcol(A::AbstractVector) = eachcol(reshape(A, size(A, 1), 1))

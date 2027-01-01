# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/arraymath.jl:7-9
function _broadcast_preserving_zero_d(f::F, A, B) where {F}
    broadcast_preserving_zero_d(f, A, B)
end

#@ base/arraymath.jl:14-16
function _broadcast_preserving_zero_d(f::F, A::Array{<:Any,N}, B::Array{<:Any,N}, Cs::Array{<:Any,N}...) where {F,N}
    map(f, A, B, Cs...)
end

#@ base/arraymath.jl:18-27
function _broadcast_preserving_zero_d(f::F, A::Array, B::Array, Cs::Array...) where {F}
    # we already know that the shapes are compatible.
    # We just need to select the size corresponding to the highest ndims
    # and reshape all the arrays to that size
    arrays = (A, B, Cs...)
    sz = mapreduce(size, (x,y) -> length(x) > length(y) ? x : y, arrays)
    # Skip reshaping where possible to avoid the overhead
    arrays_sameshape = map(x -> length(sz) == ndims(x) ? x : reshape(x, sz), arrays)
    map(f, arrays_sameshape...)
end

#@ base/arraymath.jl:29-31
function _broadcast_preserving_zero_d(f::F, A::Array, B::Number) where {F}
    map(Fix2(f, B), A)
end

#@ base/arraymath.jl:33-35
function _broadcast_preserving_zero_d(f::F, A::Number, B::Array) where {F}
    map(Fix1(f, A), B)
end

#@ base/arraymath.jl:37-42 made 38
function +(A::AbstractArray, B::AbstractArray)
    promote_shape(A, B)
    _broadcast_preserving_zero_d(+, A, B)
end

#@ base/arraymath.jl:37-42 made 38
function -(A::AbstractArray, B::AbstractArray)
    promote_shape(A, B)
    _broadcast_preserving_zero_d(-, A, B)
end

#@ base/arraymath.jl:44-44
+(A::Array) = map(+, A)

#@ base/arraymath.jl:46-52
function +(A::Array, B::Array, Cs::Array...)
    promote_shape(A, B)
    for C in Cs
        promote_shape(A, C) # check size compatibility
    end
    _broadcast_preserving_zero_d(+, A, B, Cs...)
end

#@ base/arraymath.jl:54-61 made 59
A::AbstractArray / B::Number = _broadcast_preserving_zero_d(/, A, B)

#@ base/arraymath.jl:54-61 made 56
A::Number \ B::AbstractArray = _broadcast_preserving_zero_d(\, A, B)

#@ base/arraymath.jl:54-61 made 56
A::Number * B::AbstractArray = _broadcast_preserving_zero_d(*, A, B)

#@ base/arraymath.jl:54-61 made 59
A::AbstractArray * B::Number = _broadcast_preserving_zero_d(*, A, B)

#@ base/arraymath.jl:95-95
_reverse(A, dims::D) where {D} = reverse!(copymutable(A); dims)

#@ base/arraymath.jl:105-105
reverse!(A::AbstractArray; dims::D=:) where {D} = _reverse!(A, dims)

#@ base/arraymath.jl:106-106
_reverse!(A::AbstractArray{<:Any,N}, ::Colon) where {N} = _reverse!(A, ntuple(identity, Val{N}()))

#@ base/arraymath.jl:107-107
_reverse!(A, dim::Integer) = _reverse!(A, (Int(dim),))

#@ base/arraymath.jl:108-108
_reverse!(A, dims::NTuple{M,Integer}) where {M} = _reverse!(A, Int.(dims))

#@ base/arraymath.jl:109-133
function _reverse!(A::AbstractArray{<:Any,N}, dims::NTuple{M,Int}) where {N,M}
    dims === () && return A # nothing to reverse
    dimrev = ntuple(k -> k in dims, Val{N}()) # boolean tuple indicating reversed dims

    if N < M || M != sum(dimrev)
        throw(ArgumentError("invalid dimensions $dims in reverse!"))
    end

    # swapping loop only needs to traverse ≈half of the array
    halfsz = ntuple(k -> k == dims[1] ? size(A,k) ÷ 2 : size(A,k), Val{N}())

    last1 = ntuple(k -> lastindex(A,k)+firstindex(A,k), Val{N}()) # offset for reversed index
    for i in CartesianIndices(ntuple(k -> firstindex(A,k):firstindex(A,k)-1+@inbounds(halfsz[k]), Val{N}()))
        iₜ = Tuple(i)
        iᵣ = CartesianIndex(ifelse.(dimrev, last1 .- iₜ, iₜ))
        @inbounds A[iᵣ], A[i] = A[i], A[iᵣ]
    end
    if M > 1 && isodd(size(A, dims[1]))
        # middle slice for odd dimensions must be recursively flipped
        mid = firstindex(A, dims[1]) + (size(A, dims[1]) ÷ 2)
        midslice = CartesianIndices(ntuple(k -> k == dims[1] ? (mid:mid) : (firstindex(A,k):lastindex(A,k)), Val{N}()))
        _reverse!(view(A, midslice), dims[2:end])
    end
    return A
end

#@ base/arraymath.jl:135-135
_reverse!(A::AbstractVector, dim::Tuple{Int}) = _reverse!(A, first(dim))

#@ base/arraymath.jl:156-164
function rotl90(A::AbstractMatrix)
    ind1, ind2 = axes(A)
    B = similar(A, (ind2,ind1))
    n = first(ind2)+last(ind2)
    for i=axes(A,1), j=ind2
        B[n-j,i] = A[i,j]
    end
    return B
end

#@ base/arraymath.jl:184-192
function rotr90(A::AbstractMatrix)
    ind1, ind2 = axes(A)
    B = similar(A, (ind2,ind1))
    m = first(ind1)+last(ind1)
    for i=ind1, j=axes(A,2)
        B[j,m-i] = A[i,j]
    end
    return B
end

#@ base/arraymath.jl:211-219
function rot180(A::AbstractMatrix)
    B = similar(A)
    ind1, ind2 = axes(A,1), axes(A,2)
    m, n = first(ind1)+last(ind1), first(ind2)+last(ind2)
    for j=ind2, i=ind1
        B[m-i,n-j] = A[i,j]
    end
    return B
end

#@ base/arraymath.jl:254-259
function rotl90(A::AbstractMatrix, k::Integer)
    k = mod(k, 4)
    k == 1 ? rotl90(A) :
    k == 2 ? rot180(A) :
    k == 3 ? rotr90(A) : copy(A)
end

#@ base/arraymath.jl:294-294
rotr90(A::AbstractMatrix, k::Integer) = rotl90(A,-k)

#@ base/arraymath.jl:319-319
rot180(A::AbstractMatrix, k::Integer) = mod(k, 2) == 1 ? rot180(A) : copy(A)

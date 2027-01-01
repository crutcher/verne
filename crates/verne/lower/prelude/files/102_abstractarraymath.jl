# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarraymath.jl:5-5
isreal(x::AbstractArray) = all(isreal,x)

#@ base/abstractarraymath.jl:6-6
iszero(x::AbstractArray) = all(iszero,x)

#@ base/abstractarraymath.jl:7-7
isreal(x::AbstractArray{<:Real}) = true

#@ base/abstractarraymath.jl:41-41
vec(a::AbstractArray) = reshape(a,length(a))

#@ base/abstractarraymath.jl:42-42
vec(a::AbstractVector) = a

#@ base/abstractarraymath.jl:44-44
_sub(::Tuple{}, ::Tuple{}) = ()

#@ base/abstractarraymath.jl:45-45
_sub(t::Tuple, ::Tuple{}) = t

#@ base/abstractarraymath.jl:46-46
_sub(t::Tuple, s::Tuple) = _sub(tail(t), tail(s))

#@ base/abstractarraymath.jl:85-85
dropdims(A; dims) = _dropdims(A, dims)

#@ base/abstractarraymath.jl:86-103
function _dropdims(A::AbstractArray, dims::Dims)
    for i in eachindex(dims)
        1 <= dims[i] <= ndims(A) || throw(ArgumentError("dropped dims must be in range 1:ndims(A)"))
        length(axes(A, dims[i])) == 1 || throw(ArgumentError("dropped dims must all be size 1"))
        for j = 1:i-1
            dims[j] == dims[i] && throw(ArgumentError("dropped dims must be unique"))
        end
    end
    ox = axes(A)
    ax = _foldoneto((ds, d) -> d in dims ? ds : (ds..., axes(A,d)), (), Val(ndims(A)))
    if isconcretetype(eltype(ox))
        # if all the axes are the same type, we can use the tail as the
        # axes of the result rather than extracting one at each index
        return reshape(A, ax::typeof(_sub(ox, dims)))
    else
        return reshape(A, ax)
    end
end

#@ base/abstractarraymath.jl:104-104
_dropdims(A::AbstractArray, dim::Integer) = _dropdims(A, (Int(dim),))

#@ base/abstractarraymath.jl:146-146
insertdims(A; dims) = _insertdims(A, dims)

#@ base/abstractarraymath.jl:147-165
function _insertdims(A::AbstractArray{T, N}, dims::NTuple{M, Int}) where {T, N, M}
    for i in eachindex(dims)
        1 ≤ dims[i] || throw(ArgumentError("the smallest entry in dims must be ≥ 1."))
        dims[i] ≤ N+M || throw(ArgumentError("the largest entry in dims must be not larger than the dimension of the array and the length of dims added"))
        for j = 1:i-1
            dims[j] == dims[i] && throw(ArgumentError("inserted dims must be unique"))
        end
    end

    # acc is a tuple, where the first entry is the final shape
    # the second entry of acc is a counter for the axes of A
    inds= Base._foldoneto((acc, i) ->
                            i ∈ dims
                                ? ((acc[1]..., Base.OneTo(1)), acc[2])
                                : ((acc[1]..., axes(A, acc[2])), acc[2] + 1),
                            ((), 1), Val(N+M))
    new_shape = inds[1]
    return reshape(A, new_shape)
end

#@ base/abstractarraymath.jl:166-166
_insertdims(A::AbstractArray, dim::Integer) = _insertdims(A, (Int(dim),))

#@ base/abstractarraymath.jl:194-194
conj!(A::AbstractArray{<:Number}) = (@inbounds broadcast!(conj, A, A); A)

#@ base/abstractarraymath.jl:195-195
conj!(x::AbstractArray{<:Real}) = x

#@ base/abstractarraymath.jl:196-196
conj!(A::AbstractArray) = (foreach(conj!, A); A)

#@ base/abstractarraymath.jl:220-220
conj(A::AbstractArray) = broadcast_preserving_zero_d(conj, A)

#@ base/abstractarraymath.jl:221-221
conj(A::AbstractArray{<:Real}) = A

#@ base/abstractarraymath.jl:245-245
real(A::AbstractArray) = broadcast_preserving_zero_d(real, A)

#@ base/abstractarraymath.jl:246-246
real(A::AbstractArray{<:Real}) = A

#@ base/abstractarraymath.jl:269-269
imag(A::AbstractArray) = broadcast_preserving_zero_d(imag, A)

#@ base/abstractarraymath.jl:270-270
imag(A::AbstractArray{<:Real}) = zero(A)

#@ base/abstractarraymath.jl:293-293
-(A::AbstractArray) = broadcast_preserving_zero_d(-, A)

#@ base/abstractarraymath.jl:295-295
+(x::AbstractArray{<:Number}) = x

#@ base/abstractarraymath.jl:296-296
*(x::AbstractArray{<:Number,2}) = x

#@ base/abstractarraymath.jl:327-327
@inline selectdim(A::AbstractArray, d::Integer, i) = _selectdim(A, d, i, _setindex(i, d, map(Returns(:), axes(A))...))

#@ base/abstractarraymath.jl:328-333
@noinline function _selectdim(A, d, i, idxs)
    d >= 1 || throw(ArgumentError("dimension must be ≥ 1, got $d"))
    nd = ndims(A)
    d > nd && (i == 1 || throw(BoundsError(A, (ntuple(Returns(Colon()),d-1)..., i))))
    return view(A, idxs...)
end

#@ base/abstractarraymath.jl:335-337
function circshift(a::AbstractArray, shiftamt::Real)
    circshift!(similar(a), a, (Integer(shiftamt),))
end

#@ base/abstractarraymath.jl:338-338
circshift(a::AbstractArray, shiftamt::DimsInteger) = circshift!(similar(a), a, shiftamt)

#@ base/abstractarraymath.jl:411-413
function circshift(a::AbstractArray, shiftamt)
    circshift!(similar(a), a, map(Integer, (shiftamt...,)))
end

#@ base/abstractarraymath.jl:445-447
function repeat(A::AbstractArray, counts...)
    return repeat(A, outer=counts)
end

#@ base/abstractarraymath.jl:482-484
function repeat(A::AbstractArray; inner = nothing, outer = nothing)
    return _RepeatInnerOuter.repeat(A, inner=inner, outer=outer)
end

#@ base/abstractarraymath.jl:494-494
to_tuple(t::Tuple) = t

#@ base/abstractarraymath.jl:495-495
to_tuple(x::Integer) = (x,)

#@ base/abstractarraymath.jl:496-496
to_tuple(itr) = tuple(itr...)

#@ base/abstractarraymath.jl:498-501
function pad(a, b)
    N = max(length(a), length(b))
    Base.fill_to_length(a, 1, Val(N)), Base.fill_to_length(b, 1, Val(N))
end

#@ base/abstractarraymath.jl:502-505
function pad(a, b, c)
    N = max(max(length(a), length(b)), length(c))
    Base.fill_to_length(a, 1, Val(N)), Base.fill_to_length(b, 1, Val(N)), Base.fill_to_length(c, 1, Val(N))
end

#@ base/abstractarraymath.jl:507-509
function resolve(arr::AbstractArray{<:Any, N}, inner::NTuple{N, Any}, outer::NTuple{N,Any}) where {N}
    arr, inner, outer
end

#@ base/abstractarraymath.jl:510-513
function resolve(arr, inner, outer)
    dims, inner, outer = pad(size(arr), to_tuple(inner), to_tuple(outer))
    reshape(arr, dims), inner, outer
end

#@ base/abstractarraymath.jl:514-516
function resolve(arr, inner::Nothing, outer::Nothing)
    return arr, inner, outer
end

#@ base/abstractarraymath.jl:517-520
function resolve(arr, inner::Nothing, outer)
    dims, outer = pad(size(arr), to_tuple(outer))
    reshape(arr, dims), inner, outer
end

#@ base/abstractarraymath.jl:521-524
function resolve(arr, inner, outer::Nothing)
    dims, inner = pad(size(arr), to_tuple(inner))
    reshape(arr, dims), inner, outer
end

#@ base/abstractarraymath.jl:526-552
function check(arr, inner, outer)
    if inner !== nothing
        # TODO: Currently one based indexing is demanded for inner !== nothing,
        # but not for outer !== nothing. Decide for something consistent.
        Base.require_one_based_indexing(arr)
        if !all(n -> n isa Integer, inner)
            throw(ArgumentError("repeat requires integer counts, got inner = $inner"))
        end
        if any(<(0), inner)
            throw(ArgumentError("no inner repetition count may be negative; got $inner"))
        end
        if length(inner) < ndims(arr)
            throw(ArgumentError("number of inner repetitions ($(length(inner))) cannot be less than number of dimensions of input array ($(ndims(arr)))"))
        end
    end
    if outer !== nothing
        if !all(n -> n isa Integer, outer)
            throw(ArgumentError("repeat requires integer counts, got outer = $outer"))
        end
        if any(<(0), outer)
            throw(ArgumentError("no outer repetition count may be negative; got $outer"))
        end
        if (length(outer) < ndims(arr)) && (inner !== nothing)
            throw(ArgumentError("number of outer repetitions ($(length(outer))) cannot be less than number of dimensions of input array ($(ndims(arr)))"))
        end
    end
end

#@ base/abstractarraymath.jl:554-554
repeat_inner_outer(arr, inner::Nothing, outer::Nothing) = arr

#@ base/abstractarraymath.jl:555-555
repeat_inner_outer(arr, ::Nothing, outer) = repeat_outer(arr, outer)

#@ base/abstractarraymath.jl:556-556
repeat_inner_outer(arr, inner, ::Nothing) = repeat_inner(arr, inner)

#@ base/abstractarraymath.jl:557-557
repeat_inner_outer(arr, inner, outer) = repeat_outer(repeat_inner(arr, inner), outer)

#@ base/abstractarraymath.jl:559-571
function repeat_outer(a::AbstractMatrix, (m,n)::NTuple{2, Any})
    o, p = size(a,1), size(a,2)
    b = similar(a, Base.checked_mul(o, m), Base.checked_mul(p, n))
    for j=1:n
        d = (j-1)*p+1
        R = d:d+p-1
        for i=1:m
            c = (i-1)*o+1
            @inbounds b[c:c+o-1, R] = a
        end
    end
    return b
end

#@ base/abstractarraymath.jl:573-581
function repeat_outer(a::AbstractVector, (m,)::Tuple{Any})
    o = length(a)
    b = similar(a, Base.checked_mul(o, m))
    for i=1:m
        c = (i-1)*o+1
        @inbounds b[c:c+o-1] = a
    end
    return b
end

#@ base/abstractarraymath.jl:583-597
function repeat_outer(arr::AbstractArray{<:Any,N}, dims::NTuple{N,Any}) where {N}
    insize  = size(arr)
    outsize = map(Base.checked_mul, insize, dims)
    out = similar(arr, outsize)
    for I in CartesianIndices(arr)
        for J in CartesianIndices(dims)
            TIJ = map(Tuple(I), Tuple(J), insize) do i, j, d
                i + d * (j-1)
            end
            IJ = CartesianIndex(TIJ)
            @inbounds out[IJ] = arr[I]
        end
    end
    return out
end

#@ base/abstractarraymath.jl:599-612
function repeat_inner(arr, inner)
    outsize = map(Base.checked_mul, size(arr), inner)
    out = similar(arr, outsize)
    for I in CartesianIndices(arr)
        for J in CartesianIndices(inner)
            TIJ = map(Tuple(I), Tuple(J), inner) do i, j, d
                (i-1) * d + j
            end
            IJ = CartesianIndex(TIJ)
            @inbounds out[IJ] = arr[I]
        end
    end
    return out
end

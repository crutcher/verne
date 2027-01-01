# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarray.jl:2687-2691
function _typed_hvncat(T::Type, shape::NTuple{N, Tuple}, row_first::Bool, as...) where {N}
    # function barrier after calculating the max is necessary for high performance
    nd = max(maximum(cat_ndims(a) for a ∈ as), N)
    return _typed_hvncat_shape(T, (shape..., ntuple(Returns(shape[end]), nd - N)...), row_first, as)
end

#@ base/abstractarray.jl:2693-2770
function _typed_hvncat_shape(::Type{T}, shape::NTuple{N, Tuple}, row_first, as::Tuple) where {T, N}
    length(as) > 0 ||
        throw(ArgumentError("must have at least one element"))
    all(>(0), tuple((shape...)...)) ||
        throw(ArgumentError("`shape` argument must consist of positive integers"))

    d1 = row_first ? 2 : 1
    d2 = row_first ? 1 : 2

    shapev = collect(shape) # saves allocations later
    all(!isempty, shapev) ||
        throw(ArgumentError("each level of `shape` argument must have at least one value"))
    length(shapev[end]) == 1 ||
        throw(ArgumentError("last level of shape must contain only one integer"))
    shapelength = shapev[end][1]
    lengthas = length(as)
    shapelength == lengthas || throw(ArgumentError("number of elements does not match shape; expected $(shapelength), got $lengthas)"))
    # discover dimensions
    nd = max(N, cat_ndims(as[1]))
    outdims = fill(-1, nd)
    currentdims = zeros(Int, nd)
    blockcounts = zeros(Int, nd)
    shapepos = ones(Int, nd)

    elementcount = 0
    for i ∈ eachindex(as)
        elementcount = checked_add(elementcount, cat_length(as[i]))
        wasstartblock = false
        for d ∈ 1:N
            ad = (d < 3 && row_first) ? (d == 1 ? 2 : 1) : d
            dsize = cat_size(as[i], ad)
            blockcounts[d] += 1

            if d == 1 || i == 1 || wasstartblock
                currentdims[d] = checked_add(currentdims[d], dsize)
            elseif dsize != cat_size(as[i - 1], ad)
                throw(DimensionMismatch("argument $i has a mismatched number of elements along axis $ad; \
                                         expected $(cat_size(as[i - 1], ad)), got $dsize"))
            end

            wasstartblock = blockcounts[d] == 1 # remember for next dimension

            isendblock = blockcounts[d] == shapev[d][shapepos[d]]
            if isendblock
                if outdims[d] == -1
                    outdims[d] = currentdims[d]
                elseif outdims[d] != currentdims[d]
                    throw(DimensionMismatch("argument $i has a mismatched number of elements along axis $ad; \
                                             expected $(abs(outdims[d] - (currentdims[d] - dsize))), got $dsize"))
                end
                currentdims[d] = 0
                blockcounts[d] = 0
                shapepos[d] += 1
                d > 1 && (blockcounts[d - 1] == 0 ||
                    throw(DimensionMismatch("shape in level $d is inconsistent; level counts must nest \
                                             evenly into each other")))
            end
        end
    end

    outlen = Core.checked_dims(ntuple(i -> outdims[i], Val(N))...)
    elementcount == outlen ||
        throw(ArgumentError("mismatched number of elements; expected $(outlen), got $(elementcount)"))

    if row_first
        outdims[1], outdims[2] = outdims[2], outdims[1]
    end

    # @assert all(==(0), currentdims)
    # @assert all(==(0), blockcounts)

    # copy into final array
    A = cat_similar(as[1], T, ntuple(i -> outdims[i], nd))
    if !any(iszero, outdims)
        hvncat_fill!(A, currentdims, blockcounts, d1, d2, as)
    end
    return A
end

#@ base/abstractarray.jl:2772-2812
function hvncat_fill!(A::AbstractArray{T, N}, scratch1::Vector{Int}, scratch2::Vector{Int}, d1::Int, d2::Int, as::Tuple) where {T, N}
    N > 1 || throw(ArgumentError("dimensions of the destination array must be at least 2"))
    length(scratch1) == length(scratch2) == N ||
        throw(ArgumentError("scratch vectors must have as many elements as the destination array has dimensions"))
    0 < d1 < 3 &&
    0 < d2 < 3 &&
    d1 != d2 ||
        throw(ArgumentError("d1 and d2 must be either 1 or 2, exclusive."))
    outdimsprod = cumprod(size(A))
    offsets = scratch1
    inneroffsets = scratch2
    for a ∈ as
        startindex = CartesianIndex(ntuple(i -> offsets[i] + 1, Val(N)))
        if isa(a, AbstractArray)
            if !isempty(a)
                if length(a) > 4
                    endindex = CartesianIndex(ntuple(i -> offsets[i] + cat_size(a, i), Val(N)))
                    @inbounds A[startindex:endindex] = a
                else
                    for ai ∈ a
                        @inbounds Ai = hvncat_calcindex(offsets, inneroffsets, outdimsprod, N)
                        @inbounds A[Ai] = ai
                        @inbounds for j ∈ 1:N
                            inneroffsets[j] += 1
                            inneroffsets[j] < cat_size(a, j) && break
                            inneroffsets[j] = 0
                        end
                    end
                end
            end
        else
            @inbounds A[startindex] = a
        end

        @inbounds for i ∈ (d1, d2, 3:N...)
            offsets[i] += cat_size(a, i)
            offsets[i] < cat_size(A, i) && break
            offsets[i] = 0
        end
    end
end

#@ base/abstractarray.jl:2814-2823
@propagate_inbounds function hvncat_calcindex(offsets::Vector{Int}, inneroffsets::Vector{Int},
                                                outdimsprod::NTuple{N, Int}, nd::Int) where {N}
    Ai = inneroffsets[1] + offsets[1] + 1
    for j ∈ 2:nd
        increment = inneroffsets[j] + offsets[j]
        increment *= outdimsprod[j - 1]
        Ai += increment
    end
    Ai
end

#@ base/abstractarray.jl:2948-2948
_stack(dims::D, iter) where {D<:Union{Integer, Colon}} = _stack(dims, IteratorSize(iter), iter)

#@ base/abstractarray.jl:2950-2950
_stack(dims::D, ::IteratorSize, iter) where {D} = _stack(dims, collect(iter))

#@ base/abstractarray.jl:2965-2981
function _typed_stack(::Colon, ::Type{T}, ::Type{S}, A, Aax=_iterator_axes(A)) where {T, S}
    xit = iterate(A)
    nothing === xit && return _empty_stack(:, T, S, A)
    x1, _ = xit
    ax1 = _iterator_axes(x1)
    B = similar(_ensure_array(x1), T, ax1..., Aax...)
    off = firstindex(B)
    len = length(x1)
    while xit !== nothing
        x, state = xit
        _stack_size_check(x, ax1)
        copyto!(B, off, x)
        off += len
        xit = iterate(A, state)
    end
    B
end

#@ base/abstractarray.jl:2983-2983
_iterator_axes(x) = _iterator_axes(x, IteratorSize(x))

#@ base/abstractarray.jl:2984-2984
_iterator_axes(x, ::HasLength) = (OneTo(length(x)),)

#@ base/abstractarray.jl:2985-2985
_iterator_axes(x, ::IteratorSize) = axes(x)

#@ base/abstractarray.jl:2988-2989
_typed_stack(dims::Integer, ::Type{T}, ::Type{S}, A) where {T,S} =
    _typed_stack(dims, T, S, IteratorSize(S), A)

#@ base/abstractarray.jl:2990-2996
function _typed_stack(dims::Integer, ::Type{T}, ::Type{S}, ::HasShape{N}, A) where {T,S,N}
    if dims == N+1
        _typed_stack(:, T, S, A, (_vec_axis(A),))
    else
        _dim_stack(dims, T, S, A)
    end
end

#@ base/abstractarray.jl:2997-2998
_typed_stack(dims::Integer, ::Type{T}, ::Type{S}, ::IteratorSize, A) where {T,S} =
    _dim_stack(dims, T, S, A)

#@ base/abstractarray.jl:3000-3000
_vec_axis(A, ax=_iterator_axes(A)) = length(ax) == 1 ? only(ax) : OneTo(prod(length, ax; init=1))

#@ base/abstractarray.jl:3002-3015
function _dim_stack(dims::Integer, ::Type{T}, ::Type{S}, A) where {T,S}
    xit = Iterators.peel(A)
    nothing === xit && return _empty_stack(dims, T, S, A)
    x1, xrest = xit
    ax1 = _iterator_axes(x1)
    N1 = length(ax1)+1
    dims in 1:N1 || throw(ArgumentError(LazyString("cannot stack slices ndims(x) = ", N1-1, " along dims = ", dims)))

    newaxis = _vec_axis(A)
    outax = ntuple(d -> d==dims ? newaxis : ax1[d - (d>dims)], N1)
    B = similar(_ensure_array(x1), T, outax...)
    _dim_stack!(Int(dims), B, x1, xrest)
    B
end

#@ base/abstractarray.jl:3023-3044
function _dim_stack!(dims::Int, B::AbstractArray, x1, xrest)
    before = after = 1
    for d in 1:ndims(B)
        if d < dims
            before *= size(B, d)
        elseif d > dims
            after *= size(B, d)
        end
    end
    # Linear distance in B between consecutive blocks of `before` elements of one slice
    stride = before * size(B, dims)
    # Linear index in B of the first element of the current slice
    off = firstindex(B)
    _dim_stack_slice!(B, x1, off, before, after, stride)
    ax1 = _iterator_axes(x1)
    for x in xrest
        _stack_size_check(x, ax1)
        off += before
        _dim_stack_slice!(B, x, off, before, after, stride)
    end
    return nothing
end

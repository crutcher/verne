# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarray.jl:2551-2622
function hvncat_fill!(A::Array, row_first::Bool, xs::Tuple)
    if @generated
        N = fieldcount(xs)
        N > 32 && return :(return _hvncat_fill_loop!(A, row_first, xs))
        nd = ndims(A)
        if nd <= 2
            return quote
                nr = size(A, 1)
                nc = size(A, 2)
                if nr*nc != $N
                    throw(ArgumentError("argument count $($N) does not match specified shape $(size(A))"))
                end
                if row_first
                    i::Int = 1
                    j::Int = 1
                    @nexprs $N k -> begin
                        @inbounds A[i, j] = xs[k]
                        j += 1
                        if j > nc
                            i += 1
                            j = 1
                        end
                    end
                else
                    @nexprs $N k -> begin
                        @inbounds A[k] = xs[k]
                    end
                end
                nothing
            end
        else
            return quote
                nr = size(A, 1)
                nc = size(A, 2)
                nrc = nr * nc
                na = prod(size(A)[3:end])
                if nrc * na != $N
                    throw(ArgumentError("argument count $($N) does not match specified shape $(size(A))"))
                end
                if row_first
                    d::Int = 1
                    i::Int = 1
                    dd::Int = 0
                    Ai::Int = dd + i
                    j::Int = 1
                    @nexprs $N k -> begin
                        @inbounds A[Ai] = xs[k]
                        j += 1
                        Ai += nr
                        if j > nc
                            j = 1
                            i += 1
                            if i > nr
                                i = 1
                                d += 1
                                dd = nrc * (d - 1)
                            end
                            Ai = dd + i
                        end
                    end
                else
                    @nexprs $N k -> begin
                        @inbounds A[k] = xs[k]
                    end
                end
                nothing
            end
        end
    else
        _hvncat_fill_loop!(A, row_first, xs)
    end
end

#@ base/abstractarray.jl:2624-2628
function _typed_hvncat(T::Type, dims::NTuple{N, Int}, row_first::Bool, as...) where {N}
    # function barrier after calculating the max is necessary for high performance
    nd = max(maximum(cat_ndims(a) for a ∈ as), N)
    return _typed_hvncat_dims(T, (dims..., ntuple(Returns(1), nd - N)...), row_first, as)
end

#@ base/abstractarray.jl:2630-2676
function _typed_hvncat_dims(::Type{T}, dims::NTuple{N, Int}, row_first::Bool, as::Tuple) where {T, N}
    length(as) > 0 ||
        throw(ArgumentError("must have at least one element"))
    all(>(0), dims) ||
        throw(ArgumentError("`dims` argument must contain positive integers"))
    nblocks = Core.checked_dims(dims...)
    length(as) == nblocks ||
        throw(ArgumentError("argument count does not match specified shape (expected $nblocks, got $(length(as)))"))

    d1 = row_first ? 2 : 1
    d2 = row_first ? 1 : 2

    outdims = zeros(Int, N)
    currentdims = zeros(Int, N)
    closed = N
    prev = as[1]
    for i ∈ eachindex(as)
        a = as[i]
        for k ∈ closed+2:N
            d = k == 2 ? d2 : k
            cat_size(a, d) == cat_size(prev, d) ||
                throw(DimensionMismatch("incompatible shape in element $i"))
        end
        prev = a
        closed = 0
        n = i
        for d ∈ (d1, d2, 3:N...)
            currentdims[d] = checked_add(currentdims[d], cat_size(a, d))
            n % dims[d] == 0 || break
            n ÷= dims[d]
            if n == 1
                outdims[d] = currentdims[d]
            elseif currentdims[d] != outdims[d]
                throw(DimensionMismatch("argument $i has a mismatched number of elements along axis $d"))
            end
            currentdims[d] = 0
            closed += 1
        end
    end

    # copy into final array
    A = cat_similar(as[1], T, ntuple(i -> outdims[i], N))
    # @assert all(==(0), currentdims)
    outdims .= 0
    hvncat_fill!(A, currentdims, outdims, d1, d2, as)
    return A
end

#@ base/abstractarray.jl:2681-2685
function _typed_hvncat(T::Type, shape::Tuple{Tuple}, row_first::Bool, xs...)
    length(shape[1]) > 0 ||
        throw(ArgumentError("each level of `shape` argument must have at least one value"))
    return _typed_hvncat_1d(T, shape[1][1], Val(row_first), xs...)
end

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

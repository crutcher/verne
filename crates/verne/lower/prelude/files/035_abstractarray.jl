# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarray.jl:2380-2380
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool, xs...) = _typed_hvncat(promote_eltypeof(xs...), dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2381-2381
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool, xs::T...) where T<:Number = _typed_hvncat(T, dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2382-2382
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool, xs::Number...) = _typed_hvncat(promote_typeof(xs...), dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2383-2383
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool, xs::AbstractArray...) = _typed_hvncat(promote_eltype(xs...), dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2387-2387
typed_hvncat(T::Type, dimsshape::Tuple, row_first::Bool, xs...) = _typed_hvncat(T, dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2388-2388
typed_hvncat(T::Type, dim::Int, xs...) = _typed_hvncat(T, Val(dim), xs...)

#@ base/abstractarray.jl:2392-2392
_typed_hvncat(::Type, ::Val{0}) = _typed_hvncat_0d_only_one()

#@ base/abstractarray.jl:2393-2393
_typed_hvncat(T::Type, ::Val{0}, x) = fill(convert(T, x))

#@ base/abstractarray.jl:2394-2394
_typed_hvncat(T::Type, ::Val{0}, x::Number) = fill(convert(T, x))

#@ base/abstractarray.jl:2395-2395
_typed_hvncat(T::Type, ::Val{0}, x::AbstractArray) = convert.(T, x)

#@ base/abstractarray.jl:2396-2396
_typed_hvncat(::Type, ::Val{0}, ::Any...) = _typed_hvncat_0d_only_one()

#@ base/abstractarray.jl:2397-2397
_typed_hvncat(::Type, ::Val{0}, ::Number...) = _typed_hvncat_0d_only_one()

#@ base/abstractarray.jl:2398-2398
_typed_hvncat(::Type, ::Val{0}, ::AbstractArray...) = _typed_hvncat_0d_only_one()

#@ base/abstractarray.jl:2400-2401
_typed_hvncat_0d_only_one() =
    throw(ArgumentError("a 0-dimensional array may only contain exactly one element"))

#@ base/abstractarray.jl:2404-2404
@constprop :aggressive _typed_hvncat(T::Type, dim::Int, ::Bool, xs...) = _typed_hvncat(T, Val(dim), xs...) # catches from _hvncat type promoters

#@ base/abstractarray.jl:2406-2410
function _typed_hvncat(::Type{T}, ::Val{N}) where {T, N}
    N < 0 &&
        throw(ArgumentError("concatenation dimension must be non-negative"))
    return Array{T, N}(undef, ntuple(Returns(0), Val(N)))
end

#@ base/abstractarray.jl:2412-2416
function _typed_hvncat(T::Type, ::Val{N}, xs::Number...) where N
    N < 0 &&
        throw(ArgumentError("concatenation dimension must be non-negative"))
    return reshape(T[xs...], (ntuple(Returns(1), Val(N - 1))..., length(xs)))
end

#@ base/abstractarray.jl:2418-2451
function _typed_hvncat(::Type{T}, ::Val{N}, as::AbstractArray...) where {T, N}
    # optimization for arrays that can be concatenated by copying them linearly into the destination
    # conditions: the elements must all have 1-length dimensions above N
    length(as) > 0 ||
        throw(ArgumentError("must have at least one element"))
    N < 0 &&
        throw(ArgumentError("concatenation dimension must be non-negative"))
    for a ∈ as
        ndims(a) <= N || all(x -> size(a, x) == 1, (N + 1):ndims(a)) ||
            return _typed_hvncat(T, (ntuple(Returns(1), Val(N - 1))..., length(as), 1), false, as...)
            # the extra 1 is to avoid an infinite cycle
    end

    nd = N

    Ndim = 0
    for i ∈ eachindex(as)
        Ndim += cat_size(as[i], N)
        nd = max(nd, cat_ndims(as[i]))
        for d ∈ 1:N - 1
            cat_size(as[1], d) == cat_size(as[i], d) || throw(DimensionMismatch("mismatched size along axis $d in element $i"))
        end
    end

    A = cat_similar(as[1], T, (ntuple(d -> size(as[1], d), N - 1)..., Ndim, ntuple(Returns(1), nd - N)...))
    k = 1
    for a ∈ as
        for i ∈ eachindex(a)
            A[k] = a[i]
            k += 1
        end
    end
    return A
end

#@ base/abstractarray.jl:2453-2483
function _typed_hvncat(::Type{T}, ::Val{N}, as...) where {T, N}
    length(as) > 0 ||
        throw(ArgumentError("must have at least one element"))
    N < 0 &&
        throw(ArgumentError("concatenation dimension must be non-negative"))
    nd = N
    Ndim = 0
    for i ∈ eachindex(as)
        Ndim += cat_size(as[i], N)
        nd = max(nd, cat_ndims(as[i]))
        for d ∈ 1:N-1
            cat_size(as[i], d) == 1 ||
                throw(DimensionMismatch("all dimensions of element $i other than $N must be of length 1"))
        end
    end

    A = Array{T, nd}(undef, ntuple(Returns(1), Val(N - 1))..., Ndim, ntuple(Returns(1), nd - N)...)

    k = 1
    for a ∈ as
        if a isa AbstractArray
            lena = length(a)
            copyto!(A, k, a, firstindex(a), lena)
            k += lena
        else
            A[k] = a
            k += 1
        end
    end
    return A
end

#@ base/abstractarray.jl:2487-2487
_typed_hvncat(T::Type, ::Tuple{}, ::Bool, x...) = _typed_hvncat(T, Val(0), x...)

#@ base/abstractarray.jl:2488-2488
_typed_hvncat(T::Type, ::Tuple{}, ::Bool, x::Number...) = _typed_hvncat(T, Val(0), x...)

#@ base/abstractarray.jl:2493-2493
_typed_hvncat(T::Type, dims::Tuple{Int}, ::Bool, as...) = _typed_hvncat_1d(T, dims[1], Val(false), as...)

#@ base/abstractarray.jl:2494-2494
_typed_hvncat(T::Type, dims::Tuple{Int}, ::Bool, as::Number...) = _typed_hvncat_1d(T, dims[1], Val(false), as...)

#@ base/abstractarray.jl:2496-2507
function _typed_hvncat_1d(::Type{T}, ds::Int, ::Val{row_first}, as...) where {T, row_first}
    lengthas = length(as)
    ds > 0 ||
        throw(ArgumentError("`dimsshape` argument must consist of positive integers"))
    lengthas == ds ||
        throw(ArgumentError("number of elements does not match `dimshape` argument; expected $ds, got $lengthas"))
    if row_first
        return _typed_hvncat(T, Val(2), as...)
    else
        return _typed_hvncat(T, Val(1), as...)
    end
end

#@ base/abstractarray.jl:2522-2549
function _hvncat_fill_loop!(A::Array, row_first::Bool, xs::Tuple)
    nr, nc = size(A, 1), size(A, 2)
    na = prod(size(A)[3:end])
    len = length(xs)
    nrc = nr * nc
    if nrc * na != len
        throw(ArgumentError("argument count $(len) does not match specified shape $(size(A))"))
    end
    # putting these in separate functions leads to unnecessary allocations
    if row_first
        k = 1
        for d ∈ 1:na
            dd = nrc * (d - 1)
            for i ∈ 1:nr
                Ai = dd + i
                for _ ∈ 1:nc
                    @inbounds A[Ai] = xs[k]
                    k += 1
                    Ai += nr
                end
            end
        end
    else
        for k ∈ eachindex(xs)
            @inbounds A[k] = xs[k]
        end
    end
end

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

#@ base/abstractarray.jl:2681-2685
function _typed_hvncat(T::Type, shape::Tuple{Tuple}, row_first::Bool, xs...)
    length(shape[1]) > 0 ||
        throw(ArgumentError("each level of `shape` argument must have at least one value"))
    return _typed_hvncat_1d(T, shape[1][1], Val(row_first), xs...)
end

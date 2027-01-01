# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reducedim.jl:185-199 made 195
function reducedim_init(f, op::Union{typeof(*), typeof(mul_prod)}, A::Union{AbstractArray{ComplexF16}, AbstractArray{ComplexF32}, AbstractArray{ComplexF64}, AbstractArray{Complex{Int128}}, AbstractArray{Complex{Int16}}, AbstractArray{Complex{Int32}}, AbstractArray{Complex{Int64}}, AbstractArray{Complex{Int8}}, AbstractArray{Complex{UInt128}}, AbstractArray{Complex{UInt16}}, AbstractArray{Complex{UInt32}}, AbstractArray{Complex{UInt64}}, AbstractArray{Complex{UInt8}}, AbstractArray{Float16}, AbstractArray{Float32}, AbstractArray{Float64}, AbstractArray{Int128}, AbstractArray{Int16}, AbstractArray{Int32}, AbstractArray{Int64}, AbstractArray{Int8}, AbstractArray{UInt128}, AbstractArray{UInt16}, AbstractArray{UInt32}, AbstractArray{UInt64}, AbstractArray{UInt8}}, region)
    u = one(f(one(eltype(A))))
    reducedim_initarray(A, region, op(u, u))
end

#@ base/reducedim.jl:203-203
has_fast_linear_indexing(a::AbstractArrayOrBroadcasted) = IndexStyle(a) === IndexLinear()

#@ base/reducedim.jl:204-204
has_fast_linear_indexing(a::AbstractVector) = true

#@ base/reducedim.jl:206-235
function check_reducedims(R, A)
    # Check whether R has compatible dimensions w.r.t. A for reduction
    #
    # It returns an integer value (useful for choosing implementation)
    # - If it reduces only along leading dimensions, e.g. sum(A, dims=1) or sum(A, dims=(1,2)),
    #   it returns the length of the leading slice. For the two examples above,
    #   it will be size(A, 1) or size(A, 1) * size(A, 2).
    # - Otherwise, e.g. sum(A, dims=2) or sum(A, dims=(1,3)), it returns 0.
    #
    ndims(R) <= ndims(A) || throw(DimensionMismatch("cannot reduce $(ndims(A))-dimensional array to $(ndims(R)) dimensions"))
    lsiz = 1
    had_nonreduc = false
    for i = 1:ndims(A)
        Ri, Ai = axes(R, i), axes(A, i)
        sRi, sAi = length(Ri), length(Ai)
        if sRi == 1
            if sAi > 1
                if had_nonreduc
                    lsiz = 0  # to reduce along i, but some previous dimensions were non-reducing
                else
                    lsiz *= sAi  # if lsiz was set to zero, it will stay to be zero
                end
            end
        else
            Ri == Ai || throw(DimensionMismatch("reduction on array with indices $(axes(A)) with output with indices $(axes(R))"))
            had_nonreduc = true
        end
    end
    return lsiz
end

#@ base/reducedim.jl:240-240
copyfirst!(R::AbstractArray, A::AbstractArray) = mapfirst!(identity, R, A)

#@ base/reducedim.jl:242-246
function mapfirst!(f::F, R::AbstractArray, A::AbstractArray{<:Any,N}) where {N, F}
    check_reducedims(R, A)
    t = _firstreducedslice(axes(R), axes(A))
    map!(f, R, view(A, t...))
end

#@ base/reducedim.jl:249-249
_firstreducedslice(::Tuple{}, a::Tuple{}) = ()

#@ base/reducedim.jl:250-250
_firstreducedslice(::Tuple, ::Tuple{}) = ()

#@ base/reducedim.jl:251-251
@inline _firstreducedslice(::Tuple{}, a::Tuple) = (_firstslice(a[1]), _firstreducedslice((), tail(a))...)

#@ base/reducedim.jl:252-252
@inline _firstreducedslice(r::Tuple, a::Tuple) = (length(r[1])==1 ? _firstslice(a[1]) : r[1], _firstreducedslice(tail(r), tail(a))...)

#@ base/reducedim.jl:253-253
_firstslice(i::OneTo) = OneTo(1)

#@ base/reducedim.jl:254-254
_firstslice(i::Slice) = Slice(_firstslice(i.indices))

#@ base/reducedim.jl:255-255
_firstslice(i) = i[firstindex(i):firstindex(i)]

#@ base/reducedim.jl:257-294
function _mapreducedim!(f, op, R::AbstractArray, A::AbstractArrayOrBroadcasted)
    lsiz = check_reducedims(R,A)
    isempty(A) && return R

    if has_fast_linear_indexing(A) && lsiz > 16
        # use mapreduce_impl, which is probably better tuned to achieve higher performance
        ibase = first(LinearIndices(A))-1
        for i in eachindex(R)
            r = op(@inbounds(R[i]), mapreduce_impl(f, op, A, ibase+1, ibase+lsiz))
            @inbounds R[i] = r
            ibase += lsiz
        end
        return R
    end
    indsAt, indsRt = safe_tail(axes(A)), safe_tail(axes(R)) # handle d=1 manually
    keep, Idefault = Broadcast.shapeindexer(indsRt)
    if reducedim1(R)
        # keep the accumulator as a local variable when reducing along the first dimension
        i1 = first(axes1(R))
        for IA in CartesianIndices(indsAt)
            IR = Broadcast.newindex(IA, keep, Idefault)
            @inbounds r = R[i1,IR]
            @simd for i in axes(A, 1)
                r = op(r, f(@inbounds(A[i, IA])))
            end
            @inbounds R[i1,IR] = r
        end
    else
        for IA in CartesianIndices(indsAt)
            IR = Broadcast.newindex(IA, keep, Idefault)
            @simd for i in axes(A, 1)
                v = op(@inbounds(R[i,IR]), f(@inbounds(A[i,IA])))
                @inbounds R[i,IR] = v
            end
        end
    end
    return R
end

#@ base/reducedim.jl:296-297
mapreducedim!(f, op, R::AbstractArray, A::AbstractArrayOrBroadcasted) =
    (_mapreducedim!(f, op, R, A); R)

#@ base/reducedim.jl:299-300
reducedim!(op, R::AbstractArray{RT}, A::AbstractArrayOrBroadcasted) where {RT} =
    mapreducedim!(identity, op, R, A)

#@ base/reducedim.jl:331-332
mapreduce(f, op, A::AbstractArrayOrBroadcasted, B::AbstractArrayOrBroadcasted...; kw...) =
    reduce(op, map(f, A, B...); kw...)

#@ base/reducedim.jl:334-344
function _mapreduce_dim(f, op, nt, A::AbstractArrayOrBroadcasted, ::Colon)
    # equivalent to `mapfoldl_impl(f, op, nt, A)` this logic is expanded here
    # to work around limitations in inference's recursion heuristic
    y = iterate(A)
    y === nothing && return nt
    v = op(nt, f(y[1]))
    for x in Iterators.rest(A, y[2])
        v = op(v, f(x))
    end
    return v
end

#@ base/reducedim.jl:346-347
_mapreduce_dim(f, op, ::_InitialValue, A::AbstractArrayOrBroadcasted, ::Colon) =
    _mapreduce(f, op, IndexStyle(A), A)

#@ base/reducedim.jl:349-350
_mapreduce_dim(f, op, nt, A::AbstractArrayOrBroadcasted, dims::D) where {D} =
    mapreducedim!(f, op, reducedim_initarray(A, dims, nt), A)

#@ base/reducedim.jl:352-353
_mapreduce_dim(f, op, ::_InitialValue, A::AbstractArrayOrBroadcasted, dims::D) where {D} =
    mapreducedim!(f, op, reducedim_init(f, op, A, dims), A)

#@ base/reducedim.jl:355-356
_mapreduce_dim(f, op, nt, R::ReshapedArray, ::Colon) =
    _mapreduce_dim(f, op, nt, parent(R), :)

#@ base/reducedim.jl:358-359
_mapreduce_dim(f, op, i::_InitialValue, R::ReshapedArray, ::Colon) =
    _mapreduce_dim(f, op, i, parent(R), :)

#@ base/reducedim.jl:393-393
reduce(op, A::AbstractArray; kw...) = mapreduce(identity, op, A; kw...)

#@ base/reducedim.jl:429-429
_count(f, A::AbstractArrayOrBroadcasted, dims::Colon, init) = _simple_count(f, A, init)

#@ base/reducedim.jl:430-430
_count(f, A::AbstractArrayOrBroadcasted, dims, init) = mapreduce(_bool(f), add_sum, A; dims, init)

#@ base/reducedim.jl:460-460
count!(r::AbstractArray, A::AbstractArrayOrBroadcasted; init::Bool=true) = count!(identity, r, A; init=init)

#@ base/reducedim.jl:461-462
count!(f, r::AbstractArray, A::AbstractArrayOrBroadcasted; init::Bool=true) =
    mapreducedim!(_bool(f), add_sum, initarray!(r, f, add_sum, init, A), A)

#@ base/reducedim.jl:991-1006 made 1001
_sum(a, ::Colon; kw...) = _sum(identity, a, :; kw...)

#@ base/reducedim.jl:991-1006 made 1002
_sum(f, a, ::Colon; kw...) = mapreduce(f, add_sum, a; kw...)

#@ base/reducedim.jl:991-1006 made 1004
_sum(R::ReshapedArray, ::Colon) = sum(parent(R))

#@ base/reducedim.jl:991-1006 made 1001
_prod(a, ::Colon; kw...) = _prod(identity, a, :; kw...)

#@ base/reducedim.jl:991-1006 made 1002
_prod(f, a, ::Colon; kw...) = mapreduce(f, mul_prod, a; kw...)

#@ base/reducedim.jl:991-1006 made 1004
_prod(R::ReshapedArray, ::Colon) = prod(parent(R))

#@ base/reducedim.jl:991-1006 made 1001
_maximum(a, ::Colon; kw...) = _maximum(identity, a, :; kw...)

#@ base/reducedim.jl:991-1006 made 1002
_maximum(f, a, ::Colon; kw...) = mapreduce(f, max, a; kw...)

#@ base/reducedim.jl:991-1006 made 1004
_maximum(R::ReshapedArray, ::Colon) = maximum(parent(R))

#@ base/reducedim.jl:991-1006 made 1001
_minimum(a, ::Colon; kw...) = _minimum(identity, a, :; kw...)

#@ base/reducedim.jl:991-1006 made 1002
_minimum(f, a, ::Colon; kw...) = mapreduce(f, min, a; kw...)

#@ base/reducedim.jl:991-1006 made 1004
_minimum(R::ReshapedArray, ::Colon) = minimum(parent(R))

#@ base/reducedim.jl:991-1006 made 1001
_extrema(a, ::Colon; kw...) = _extrema(identity, a, :; kw...)

#@ base/reducedim.jl:991-1006 made 1002
_extrema(f, a, ::Colon; kw...) = mapreduce(ExtremaMap(f), _extrema_rf, a; kw...)

#@ base/reducedim.jl:991-1006 made 1004
_extrema(R::ReshapedArray, ::Colon) = extrema(parent(R))

#@ base/reducedim.jl:1008-1008
any(a::AbstractArray; kw...) = any(identity, a; kw...)

#@ base/reducedim.jl:1010-1010
all(a::AbstractArray; kw...) = all(identity, a; kw...)

#@ base/reducedim.jl:1013-1028 made 1021
sum!(f, r::AbstractArray, A::AbstractArray; init::Bool = true) = mapreducedim!(f, add_sum, initarray!(r, f, add_sum, init, A), A)

#@ base/reducedim.jl:1013-1028 made 1023
sum!(r::AbstractArray, A::AbstractArray; init::Bool = true) = sum!(identity, r, A; init = init)

#@ base/reducedim.jl:1013-1028 made 1021
prod!(f, r::AbstractArray, A::AbstractArray; init::Bool = true) = mapreducedim!(f, mul_prod, initarray!(r, f, mul_prod, init, A), A)

#@ base/reducedim.jl:1013-1028 made 1023
prod!(r::AbstractArray, A::AbstractArray; init::Bool = true) = prod!(identity, r, A; init = init)

#@ base/reducedim.jl:1013-1028 made 1021
maximum!(f, r::AbstractArray, A::AbstractArray; init::Bool = true) = mapreducedim!(f, max, initarray!(r, f, max, init, A), A)

#@ base/reducedim.jl:1013-1028 made 1023
maximum!(r::AbstractArray, A::AbstractArray; init::Bool = true) = maximum!(identity, r, A; init = init)

# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reducedim.jl:991-1006 made 1004
_minimum(R::ReshapedArray, ::Colon) = minimum(parent(R))

#@ base/reducedim.jl:991-1006 made 997
@inline (extrema(a::AbstractArray; dims::D = (:), kw...) where D) = _extrema(a, dims; kw...)

#@ base/reducedim.jl:991-1006 made 998
@inline (extrema(f, a::AbstractArray; dims::D = (:), kw...) where D) = _extrema(f, a, dims; kw...)

#@ base/reducedim.jl:991-1006 made 1001
_extrema(a, ::Colon; kw...) = _extrema(identity, a, :; kw...)

#@ base/reducedim.jl:991-1006 made 1002
_extrema(f, a, ::Colon; kw...) = mapreduce(ExtremaMap(f), _extrema_rf, a; kw...)

#@ base/reducedim.jl:991-1006 made 1004
_extrema(R::ReshapedArray, ::Colon) = extrema(parent(R))

#@ base/reducedim.jl:1008-1008
any(a::AbstractArray; kw...) = any(identity, a; kw...)

#@ base/reducedim.jl:1009-1009
any(f, a::AbstractArray; dims::D=:) where D = _any(f, a, dims)

#@ base/reducedim.jl:1010-1010
all(a::AbstractArray; kw...) = all(identity, a; kw...)

#@ base/reducedim.jl:1011-1011
all(f, a::AbstractArray; dims::D=:) where D = _all(f, a, dims)

#@ base/reducedim.jl:1013-1028 made 1021
sum!(f, r::AbstractArray, A::AbstractArray; init::Bool = true) = mapreducedim!(f, add_sum, initarray!(r, f, add_sum, init, A), A)

#@ base/reducedim.jl:1013-1028 made 1023
sum!(r::AbstractArray, A::AbstractArray; init::Bool = true) = sum!(identity, r, A; init = init)

#@ base/reducedim.jl:1013-1028 made 1025
(_sum(A, dims::D; kw...) where D) = _sum(identity, A, dims; kw...)

#@ base/reducedim.jl:1013-1028 made 1026
(_sum(f, A, dims::D; kw...) where D) = mapreduce(f, add_sum, A; dims = dims, kw...)

#@ base/reducedim.jl:1013-1028 made 1021
prod!(f, r::AbstractArray, A::AbstractArray; init::Bool = true) = mapreducedim!(f, mul_prod, initarray!(r, f, mul_prod, init, A), A)

#@ base/reducedim.jl:1013-1028 made 1023
prod!(r::AbstractArray, A::AbstractArray; init::Bool = true) = prod!(identity, r, A; init = init)

#@ base/reducedim.jl:1013-1028 made 1025
(_prod(A, dims::D; kw...) where D) = _prod(identity, A, dims; kw...)

#@ base/reducedim.jl:1013-1028 made 1026
(_prod(f, A, dims::D; kw...) where D) = mapreduce(f, mul_prod, A; dims = dims, kw...)

#@ base/reducedim.jl:1013-1028 made 1021
maximum!(f, r::AbstractArray, A::AbstractArray; init::Bool = true) = mapreducedim!(f, max, initarray!(r, f, max, init, A), A)

#@ base/reducedim.jl:1013-1028 made 1023
maximum!(r::AbstractArray, A::AbstractArray; init::Bool = true) = maximum!(identity, r, A; init = init)

#@ base/reducedim.jl:1013-1028 made 1025
(_maximum(A, dims::D; kw...) where D) = _maximum(identity, A, dims; kw...)

#@ base/reducedim.jl:1013-1028 made 1026
(_maximum(f, A, dims::D; kw...) where D) = mapreduce(f, max, A; dims = dims, kw...)

#@ base/reducedim.jl:1013-1028 made 1021
minimum!(f, r::AbstractArray, A::AbstractArray; init::Bool = true) = mapreducedim!(f, min, initarray!(r, f, min, init, A), A)

#@ base/reducedim.jl:1013-1028 made 1023
minimum!(r::AbstractArray, A::AbstractArray; init::Bool = true) = minimum!(identity, r, A; init = init)

#@ base/reducedim.jl:1013-1028 made 1025
(_minimum(A, dims::D; kw...) where D) = _minimum(identity, A, dims; kw...)

#@ base/reducedim.jl:1013-1028 made 1026
(_minimum(f, A, dims::D; kw...) where D) = mapreduce(f, min, A; dims = dims, kw...)

#@ base/reducedim.jl:1013-1028 made 1021
all!(f, r::AbstractArray, A::AbstractArray; init::Bool = true) = mapreducedim!(f, and_all, initarray!(r, f, and_all, init, A), A)

#@ base/reducedim.jl:1013-1028 made 1023
all!(r::AbstractArray, A::AbstractArray; init::Bool = true) = all!(identity, r, A; init = init)

#@ base/reducedim.jl:1013-1028 made 1025
(_all(A, dims::D; kw...) where D) = _all(identity, A, dims; kw...)

#@ base/reducedim.jl:1013-1028 made 1026
(_all(f, A, dims::D; kw...) where D) = mapreduce(f, and_all, A; dims = dims, kw...)

#@ base/reducedim.jl:1013-1028 made 1021
any!(f, r::AbstractArray, A::AbstractArray; init::Bool = true) = mapreducedim!(f, or_any, initarray!(r, f, or_any, init, A), A)

#@ base/reducedim.jl:1013-1028 made 1023
any!(r::AbstractArray, A::AbstractArray; init::Bool = true) = any!(identity, r, A; init = init)

#@ base/reducedim.jl:1013-1028 made 1025
(_any(A, dims::D; kw...) where D) = _any(identity, A, dims; kw...)

#@ base/reducedim.jl:1013-1028 made 1026
(_any(f, A, dims::D; kw...) where D) = mapreduce(f, or_any, A; dims = dims, kw...)

#@ base/reducedim.jl:1013-1028 made 1021
extrema!(f, r::AbstractArray, A::AbstractArray; init::Bool = true) = mapreducedim!(ExtremaMap(f), _extrema_rf, initarray!(r, ExtremaMap(f), _extrema_rf, init, A), A)

#@ base/reducedim.jl:1013-1028 made 1023
extrema!(r::AbstractArray, A::AbstractArray; init::Bool = true) = extrema!(identity, r, A; init = init)

#@ base/reducedim.jl:1013-1028 made 1025
(_extrema(A, dims::D; kw...) where D) = _extrema(identity, A, dims; kw...)

#@ base/reducedim.jl:1013-1028 made 1026
(_extrema(f, A, dims::D; kw...) where D) = mapreduce(ExtremaMap(f), _extrema_rf, A; dims = dims, kw...)

#@ base/reducedim.jl:1033-1081
function findminmax!(f, op, Rval, Rind, A::AbstractArray{T,N}) where {T,N}
    (isempty(Rval) || isempty(A)) && return Rval, Rind
    check_reducedims(Rval, A)
    for i = 1:N
        axes(Rval, i) == axes(Rind, i) || throw(DimensionMismatch("Find-reduction: outputs must have the same indices"))
    end
    # If we're reducing along dimension 1, for efficiency we can make use of a temporary.
    # Otherwise, keep the result in Rval/Rind so that we traverse A in storage order.
    indsAt, indsRt = safe_tail(axes(A)), safe_tail(axes(Rval))
    keep, Idefault = Broadcast.shapeindexer(indsRt)
    ks = keys(A)
    y = iterate(ks)
    zi = zero(eltype(ks))
    if reducedim1(Rval)
        i1 = first(axes1(Rval))
        for IA in CartesianIndices(indsAt)
            IR = Broadcast.newindex(IA, keep, Idefault)
            @inbounds tmpRv = Rval[i1,IR]
            @inbounds tmpRi = Rind[i1,IR]
            for i in axes(A,1)
                k, kss = y::Tuple
                tmpAv = f(@inbounds(A[i,IA]))
                if tmpRi == zi || op(tmpRv, tmpAv)
                    tmpRv = tmpAv
                    tmpRi = k
                end
                y = iterate(ks, kss)
            end
            @inbounds Rval[i1,IR] = tmpRv
            @inbounds Rind[i1,IR] = tmpRi
        end
    else
        for IA in CartesianIndices(indsAt)
            IR = Broadcast.newindex(IA, keep, Idefault)
            for i in axes(A, 1)
                k, kss = y::Tuple
                tmpAv = f(@inbounds(A[i,IA]))
                @inbounds tmpRv = Rval[i,IR]
                @inbounds tmpRi = Rind[i,IR]
                if tmpRi == zi || op(tmpRv, tmpAv)
                    @inbounds Rval[i,IR] = tmpAv
                    @inbounds Rind[i,IR] = k
                end
                y = iterate(ks, kss)
            end
        end
    end
    Rval, Rind
end

#@ base/reducedim.jl:1092-1095
function findmin!(rval::AbstractArray, rind::AbstractArray, A::AbstractArray;
                  init::Bool=true)
    findminmax!(identity, isgreater, init && !isempty(A) ? fill!(rval, first(A)) : rval, fill!(rind,zero(eltype(keys(A)))), A)
end

#@ base/reducedim.jl:1117-1117
findmin(A::AbstractArray; dims::D=:) where {D} = _findmin(A, dims)

#@ base/reducedim.jl:1118-1118
_findmin(A, dims::D) where {D} = _findmin(identity, A, dims)

#@ base/reducedim.jl:1140-1140
findmin(f, A::AbstractArray; dims::D=:) where {D} = _findmin(f, A, dims)

#@ base/reducedim.jl:1142-1154
function _findmin(f, A, region::D) where {D}
    ri = reduced_indices0(A, region)
    if isempty(A)
        if prod(map(length, reduced_indices(A, region))) != 0
            throw(ArgumentError("collection slices must be non-empty"))
        end
        similar(A, promote_op(f, eltype(A)), ri), zeros(eltype(keys(A)), ri)
    else
        fA = f(first(A))
        findminmax!(f, isgreater, fill!(similar(A, _findminmax_inittype(f, A), ri), fA),
                    zeros(eltype(keys(A)), ri), A)
    end
end

#@ base/reducedim.jl:1165-1168
function findmax!(rval::AbstractArray, rind::AbstractArray, A::AbstractArray;
                  init::Bool=true)
    findminmax!(identity, isless, init && !isempty(A) ? fill!(rval, first(A)) : rval, fill!(rind,zero(eltype(keys(A)))), A)
end

#@ base/reducedim.jl:1190-1190
findmax(A::AbstractArray; dims::D=:) where {D} = _findmax(A, dims)

#@ base/reducedim.jl:1191-1191
_findmax(A, dims::D) where {D} = _findmax(identity, A, dims)

#@ base/reducedim.jl:1213-1213
findmax(f, A::AbstractArray; dims::D=:) where {D} = _findmax(f, A, dims)

#@ base/reducedim.jl:1215-1227
function _findmax(f, A, region::D) where {D}
    ri = reduced_indices0(A, region)
    if isempty(A)
        if prod(map(length, reduced_indices(A, region))) != 0
            throw(ArgumentError("collection slices must be non-empty"))
        end
        similar(A, promote_op(f, eltype(A)), ri), zeros(eltype(keys(A)), ri)
    else
        fA = f(first(A))
        findminmax!(f, isless, fill!(similar(A, _findminmax_inittype(f, A), ri), fA),
                    zeros(eltype(keys(A)), ri), A)
    end
end

#@ base/reducedim.jl:1229-1237
function _findminmax_inittype(f, A::AbstractArray)
    T = _realtype(f, promote_union(eltype(A)))
    v0 = f(first(A))
    # First conditional: T is >: typeof(v0), so return it
    # Second conditional: handle missing specifically, as most often, f(missing) = missing;
    # certainly, some predicate functions return Bool, but not all.
    # Else, return the type of the transformation.
    return v0 isa T ? T : Missing <: eltype(A) ? Union{Missing, typeof(v0)} : typeof(v0)
end

#@ base/reducedim.jl:1239-1239
reducedim1(R) = length(axes1(R)) == 1

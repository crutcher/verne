# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarray.jl:820-820
similar(a::AbstractArray, ::Type{T}) where {T}                     = similar(a, T, axes(a))

#@ base/abstractarray.jl:821-821
similar(a::AbstractArray{T}, dims::Tuple) where {T}                = similar(a, T, dims)

#@ base/abstractarray.jl:822-822
similar(a::AbstractArray{T}, dims::DimOrInd...) where {T}          = similar(a, T, dims)

#@ base/abstractarray.jl:823-823
similar(a::AbstractArray, ::Type{T}, dims::DimOrInd...) where {T}  = similar(a, T, dims)

#@ base/abstractarray.jl:829-829
similar(a::AbstractArray, ::Type{T}, dims::Tuple{Union{Integer, AbstractOneTo}, Vararg{Union{Integer, AbstractOneTo}}}) where {T} = similar(a, T, to_shape(dims))

#@ base/abstractarray.jl:832-832
similar(a::AbstractArray, ::Type{T}, dims::Tuple{Union{Integer, OneTo}, Vararg{Union{Integer, OneTo}}}) where {T} = similar(a, T, to_shape(dims))

#@ base/abstractarray.jl:834-834
similar(a::AbstractArray, ::Type{T}, dims::Dims{N}) where {T,N}    = Array{T,N}(undef, dims)

#@ base/abstractarray.jl:836-836
to_shape(::Tuple{}) = ()

#@ base/abstractarray.jl:837-837
to_shape(dims::Dims) = dims

#@ base/abstractarray.jl:838-838
to_shape(dims::DimsOrInds) = map(to_shape, dims)::DimsOrInds

#@ base/abstractarray.jl:840-840
to_shape(i::Int) = i

#@ base/abstractarray.jl:841-841
to_shape(i::Integer) = Int(i)

#@ base/abstractarray.jl:842-842
to_shape(r::AbstractOneTo) = _to_shape(last(r))

#@ base/abstractarray.jl:843-843
_to_shape(x::Integer) = to_shape(x)

#@ base/abstractarray.jl:844-844
_to_shape(x) = Int(x)

#@ base/abstractarray.jl:845-845
to_shape(r::AbstractUnitRange) = r

#@ base/abstractarray.jl:869-869
similar(::Type{T}, dims::DimOrInd...) where {T<:AbstractArray} = similar(T, dims)

#@ base/abstractarray.jl:870-870
similar(::Type{T}, shape::Tuple{Union{Integer, AbstractOneTo}, Vararg{Union{Integer, AbstractOneTo}}}) where {T<:AbstractArray} = similar(T, to_shape(shape))

#@ base/abstractarray.jl:872-872
similar(::Type{T}, shape::Tuple{Union{Integer, OneTo}, Vararg{Union{Integer, OneTo}}}) where {T<:AbstractArray} = similar(T, to_shape(shape))

#@ base/abstractarray.jl:873-873
similar(::Type{T}, dims::Dims) where {T<:AbstractArray} = T(undef, dims)

#@ base/abstractarray.jl:892-892
empty(a::AbstractVector{T}, ::Type{U}=T) where {T,U} = similar(a, U, 0)

#@ base/abstractarray.jl:895-895
emptymutable(a::AbstractVector{T}, ::Type{U}=T) where {T,U} = Vector{U}()

#@ base/abstractarray.jl:896-896
emptymutable(itr, ::Type{U}) where {U} = Vector{U}()

#@ base/abstractarray.jl:920-927
function copy!(dst::AbstractVector, src::AbstractVector)
    firstindex(dst) == firstindex(src) || throw(ArgumentError(
        "vectors must have the same offset for copy! (consider using `copyto!`)"))
    if length(dst) != length(src)
        resize!(dst, length(src))
    end
    copyto!(dst, src)
end

#@ base/abstractarray.jl:929-933
function copy!(dst::AbstractArray, src::AbstractArray)
    axes(dst) == axes(src) || throw(ArgumentError(
        "arrays must have the same axes for copy! (consider using `copyto!`)"))
    copyto!(dst, src)
end

#@ base/abstractarray.jl:941-951
function copyto!(dest::AbstractArray, src)
    destiter = eachindex(dest)
    y = iterate(destiter)
    for x in src
        y === nothing &&
            throw(ArgumentError("destination has fewer elements than required"))
        dest[y[1]] = x
        y = iterate(destiter, y[2])
    end
    return dest
end

#@ base/abstractarray.jl:953-971
function copyto!(dest::AbstractArray, dstart::Integer, src)
    i = Int(dstart)
    if haslength(src) && length(dest) > 0
        n = length(src)
        n == 0 && return dest
        @boundscheck checkbounds(dest, i)
        @boundscheck n <= lastindex(dest) - i + 1 || throw_boundserror(dest, i)
        for x in src
            @inbounds dest[i] = x
            i += 1
        end
    else
        for x in src
            dest[i] = x
            i += 1
        end
    end
    return dest
end

#@ base/abstractarray.jl:974-1000
function copyto!(dest::AbstractArray, dstart::Integer, src, sstart::Integer)
    if (sstart < 1)
        throw(ArgumentError(LazyString("source start offset (",sstart,") is < 1")))
    end
    y = iterate(src)
    for j = 1:(sstart-1)
        if y === nothing
            throw(ArgumentError(LazyString(
                "source has fewer elements than required, ",
                "expected at least ", sstart,", got ", j-1)))
        end
        y = iterate(src, y[2])
    end
    if y === nothing
        throw(ArgumentError(LazyString(
            "source has fewer elements than required, ",
            "expected at least ",sstart," got ", sstart-1)))
    end
    i = Int(dstart)
    while y !== nothing
        val, st = y
        dest[i] = val
        i += 1
        y = iterate(src, st)
    end
    return dest
end

#@ base/abstractarray.jl:1003-1037
function copyto!(dest::AbstractArray, dstart::Integer, src, sstart::Integer, n::Integer)
    n < 0 && throw(ArgumentError(LazyString("tried to copy n=",n,
        ", elements, but n should be non-negative")))
    n == 0 && return dest
    inds = LinearIndices(dest)
    sstart < 1 && throw(ArgumentError(LazyString("source start offset (",
        sstart,") is < 1")))
    (dstart ∈ inds && n <= last(inds) - dstart + 1) || throw_boundserror(dest, dstart)
    dstart = Int(dstart)
    n = Int(n)
    dmax = dstart + n - 1
    y = iterate(src)
    for j = 1:(sstart-1)
        if y === nothing
            throw(ArgumentError(LazyString(
                "source has fewer elements than required, ",
                "expected at least ",sstart,", got ",j-1)))
        end
        y = iterate(src, y[2])
    end
    if y === nothing
        throw(ArgumentError(LazyString(
            "source has fewer elements than required, ",
            "expected at least ",sstart," got ", sstart-1)))
    end
    val, st = y
    i = dstart
    @inbounds dest[i] = val
    for val in Iterators.take(Iterators.rest(src, st), n-1)
        i += 1
        @inbounds dest[i] = val
    end
    i < dmax && throw(BoundsError(dest, i))
    return dest
end

#@ base/abstractarray.jl:1072-1080
function copyto!(dest::AbstractArray, src::AbstractArray)
    isempty(src) && return dest
    src′ = unalias(dest, src)
    if dest isa BitArray
        # avoid ambiguities with other copyto!(::AbstractArray, ::SourceArray) methods
        return _copyto_bitarray!(dest, src′)
    end
    copyto_unaliased!(IndexStyle(dest), dest, IndexStyle(src′), src′)
end

#@ base/abstractarray.jl:1082-1086
function copyto!(deststyle::IndexStyle, dest::AbstractArray, srcstyle::IndexStyle, src::AbstractArray)
    isempty(src) && return dest
    src′ = unalias(dest, src)
    copyto_unaliased!(deststyle, dest, srcstyle, src′)
end

#@ base/abstractarray.jl:1088-1128
function copyto_unaliased!(deststyle::IndexStyle, dest::AbstractArray, srcstyle::IndexStyle, src::AbstractArray)
    isempty(src) && return dest
    destinds, srcinds = LinearIndices(dest), LinearIndices(src)
    idf, isf = first(destinds), first(srcinds)
    Δi = idf - isf
    (checkbounds(Bool, destinds, isf+Δi) & checkbounds(Bool, destinds, last(srcinds)+Δi)) ||
        throw(BoundsError(dest, srcinds))
    if deststyle isa IndexLinear
        if srcstyle isa IndexLinear
            # Single-index implementation
            @inbounds for i in srcinds
                dest[i + Δi] = src[i]
            end
        else
            # Dual-index implementation
            i = idf - 1
            @inbounds for a in src
                dest[i+=1] = a
            end
        end
    else
        iterdest, itersrc = eachindex(dest), eachindex(src)
        if iterdest == itersrc
            # Shared-iterator implementation
            for I in iterdest
                @inbounds dest[I] = src[I]
            end
        elseif axes(dest) == axes(src)
            # Same shape: one Cartesian iteration keeps the inner loop contiguous
            for I in CartesianIndices(dest)
                @inbounds dest[I] = src[I]
            end
        else
            # Dual-iterator implementation
            for (Idest, Isrc) in zip(iterdest, itersrc)
                @inbounds dest[Idest] = src[Isrc]
            end
        end
    end
    return dest
end

#@ base/abstractarray.jl:1130-1132
function copyto!(dest::AbstractArray, dstart::Integer, src::AbstractArray)
    copyto!(dest, dstart, src, first(LinearIndices(src)), length(src))
end

#@ base/abstractarray.jl:1134-1138
function copyto!(dest::AbstractArray, dstart::Integer, src::AbstractArray, sstart::Integer)
    srcinds = LinearIndices(src)
    checkbounds(Bool, srcinds, sstart) || throw(BoundsError(src, sstart))
    copyto!(dest, dstart, src, sstart, last(srcinds)-sstart+1)
end

#@ base/abstractarray.jl:1140-1157
function copyto!(dest::AbstractArray, dstart::Integer,
                 src::AbstractArray, sstart::Integer,
                 n::Integer)
    n == 0 && return dest
    n < 0 && throw(ArgumentError(LazyString("tried to copy n=",
        n," elements, but n should be non-negative")))
    destinds, srcinds = LinearIndices(dest), LinearIndices(src)
    (checkbounds(Bool, destinds, dstart) && n <= last(destinds) - dstart + 1) || throw_boundserror(dest, dstart)
    (checkbounds(Bool, srcinds, sstart)  && n <= last(srcinds) - sstart + 1)  || throw_boundserror(src, sstart)
    dstart = Int(dstart)
    sstart = Int(sstart)
    n = Int(n)
    src′ = unalias(dest, src)
    @inbounds for i = 0:n-1
        dest[dstart+i] = src′[sstart+i]
    end
    return dest
end

#@ base/abstractarray.jl:1159-1162
function copy(a::AbstractArray)
    @_propagate_inbounds_meta
    copymutable(a)
end

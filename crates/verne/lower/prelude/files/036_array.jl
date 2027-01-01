# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/array.jl:631-653 made 633
zeros(dims::DimOrInd...) = zeros(dims)

#@ base/array.jl:631-653 made 634
(zeros(::Type{T}, dims::DimOrInd...) where T) = zeros(T, dims)

#@ base/array.jl:631-653 made 635
zeros(dims::Tuple{Vararg{DimOrInd}}) = zeros(Float64, dims)

#@ base/array.jl:631-653 made 636
(zeros(::Type{T}, dims::NTuple{N, Union{Integer, OneTo}}) where {T, N}) = zeros(T, map(to_dim, dims))

#@ base/array.jl:631-653 made 637
function zeros(::Type{T}, dims::NTuple{N, Integer}) where {T, N}
    a = Array{T, N}(undef, dims)
    fill!(a, zero(T))
    return a
end

#@ base/array.jl:631-653 made 642
function zeros(::Type{T}, dims::Tuple{}) where T
    a = Array{T}(undef)
    fill!(a, zero(T))
    return a
end

#@ base/array.jl:631-653 made 647
function zeros(::Type{T}, dims::NTuple{N, DimOrInd}) where {T, N}
    a = similar(Array{T, N}, dims)
    fill!(a, zero(T))
    return a
end

#@ base/array.jl:631-653 made 633
ones(dims::DimOrInd...) = ones(dims)

#@ base/array.jl:631-653 made 634
(ones(::Type{T}, dims::DimOrInd...) where T) = ones(T, dims)

#@ base/array.jl:631-653 made 635
ones(dims::Tuple{Vararg{DimOrInd}}) = ones(Float64, dims)

#@ base/array.jl:631-653 made 636
(ones(::Type{T}, dims::NTuple{N, Union{Integer, OneTo}}) where {T, N}) = ones(T, map(to_dim, dims))

#@ base/array.jl:631-653 made 637
function ones(::Type{T}, dims::NTuple{N, Integer}) where {T, N}
    a = Array{T, N}(undef, dims)
    fill!(a, one(T))
    return a
end

#@ base/array.jl:631-653 made 642
function ones(::Type{T}, dims::Tuple{}) where T
    a = Array{T}(undef)
    fill!(a, one(T))
    return a
end

#@ base/array.jl:631-653 made 647
function ones(::Type{T}, dims::NTuple{N, DimOrInd}) where {T, N}
    a = similar(Array{T, N}, dims)
    fill!(a, one(T))
    return a
end

#@ base/array.jl:657-657
convert(::Type{T}, a::AbstractArray) where {T<:Array} = a isa T ? a : T(a)::T

#@ base/array.jl:659-659
promote_rule(a::Type{Array{T,n}}, b::Type{Array{S,n}}) where {T,n,S} = el_same(promote_type(T,S), a, b)

#@ base/array.jl:664-664
Array{T,N}(x::AbstractArray{S,N})         where {T,N,S} = copyto_axcheck!(Array{T,N}(undef, size(x)), x)

#@ base/array.jl:665-665
AbstractArray{T,N}(A::AbstractArray{S,N}) where {T,N,S} = copyto_axcheck!(similar(A,T), A)

#@ base/array.jl:684-684
collect(::Type{T}, itr) where {T} = _collect(T, itr, IteratorSize(itr))

#@ base/array.jl:686-687
_collect(::Type{T}, itr, isz::Union{HasLength,HasShape}) where {T} =
    copyto!(_array_for_inner(T, isz, _similar_shape(itr, isz)), itr)

#@ base/array.jl:688-694
function _collect(::Type{T}, itr, isz::SizeUnknown) where T
    a = Vector{T}()
    for x in itr
        push!(a, x)
    end
    return a
end

#@ base/array.jl:697-697
_similar_for(c, ::Type{T}, itr, isz, shp) where {T} = similar(c, T)

#@ base/array.jl:699-699
_similar_shape(itr, ::SizeUnknown) = nothing

#@ base/array.jl:700-700
_similar_shape(itr, ::HasLength) = length(itr)::Integer

#@ base/array.jl:701-701
_similar_shape(itr, ::HasShape) = axes(itr)

#@ base/array.jl:703-704
_similar_for(c::AbstractArray, ::Type{T}, itr, ::SizeUnknown, ::Nothing) where {T} =
    similar(c, T, 0)

#@ base/array.jl:705-706
_similar_for(c::AbstractArray, ::Type{T}, itr, ::HasLength, len::Integer) where {T} =
    similar(c, T, len)

#@ base/array.jl:707-708
_similar_for(c::AbstractArray, ::Type{T}, itr, ::HasShape, axs) where {T} =
    similar(c, T, axs)

#@ base/array.jl:711-711
_array_for_inner(::Type{T}, ::SizeUnknown, ::Nothing) where {T} = Vector{T}(undef, 0)

#@ base/array.jl:712-712
_array_for_inner(::Type{T}, ::HasLength, len::Integer) where {T} = Vector{T}(undef, Int(len))

#@ base/array.jl:713-713
_array_for_inner(::Type{T}, ::HasShape{N}, axs) where {T,N} = similar(Array{T,N}, axs)

#@ base/array.jl:716-716
_array_for(::Type{T}, itr, isz) where {T} = _array_for_inner(T, isz, _similar_shape(itr, isz))

#@ base/array.jl:771-771
collect(itr) = _collect(1:1 #= Array =#, itr, IteratorEltype(itr), IteratorSize(itr))

#@ base/array.jl:773-773
collect(A::AbstractArray) = _collect_indices(axes(A), A)

#@ base/array.jl:775-775
collect_similar(cont, itr) = _collect(cont, itr, IteratorEltype(itr), IteratorSize(itr))

#@ base/array.jl:777-778
_collect(cont, itr, ::HasEltype, isz::Union{HasLength,HasShape}) =
    copyto!(_similar_for(cont, eltype(itr), itr, isz, _similar_shape(itr, isz)), itr)

#@ base/array.jl:780-786
function _collect(cont, itr, ::HasEltype, isz::SizeUnknown)
    a = _similar_for(cont, eltype(itr), itr, isz, nothing)
    for x in itr
        push!(a,x)
    end
    return a
end

#@ base/array.jl:788-792
function _collect_indices(::Tuple{}, A)
    dest = Array{eltype(A),0}(undef)
    isempty(A) && return dest
    return copyto_unaliased!(IndexStyle(dest), dest, IndexStyle(A), A)
end

#@ base/array.jl:793-797
function _collect_indices(indsA::Tuple{Vararg{OneTo}}, A)
    dest = Array{eltype(A)}(undef, length.(indsA))
    isempty(A) && return dest
    return copyto_unaliased!(IndexStyle(dest), dest, IndexStyle(A), A)
end

#@ base/array.jl:798-801
function _collect_indices(indsA, A)
    B = Array{eltype(A)}(undef, length.(indsA))
    copyto!(B, CartesianIndices(axes(B)), A, CartesianIndices(indsA))
end

#@ base/array.jl:805-815
function _iterator_upper_bound(itr)
    x = iterate(itr)
    while x !== nothing
        val = getfield(x, 1)
        if inferencebarrier(nothing)
            return val
        end
        x = iterate(itr, getfield(x, 2))
    end
    throw(nothing)
end

#@ base/array.jl:833-853
function collect(itr::Generator)
    isz = IteratorSize(itr.iter)
    et = @default_eltype(itr)
    if isa(isz, SizeUnknown)
        return grow_to!(Vector{et}(), itr)
    else
        shp = _similar_shape(itr, isz)
        y = iterate(itr)
        if y === nothing
            return _array_for_inner(et, isz, shp)
        end
        v1, st = y
        dest = _array_for_inner(typeof(v1), isz, shp)
        # The typeassert gives inference a helping hand on the element type and dimensionality
        # (work-around for #28382)
        et′ = et <: Type ? Type : et
        RT = !(dest isa AbstractArray) ? Any :
             isconcretetype(et′) ? AbstractArray{et′, ndims(dest)} : AbstractArray{<:et′, ndims(dest)}
        collect_to_with_first!(dest, v1, itr, st)::RT
    end
end

#@ base/array.jl:855-856
_collect(c, itr, ::EltypeUnknown, isz::SizeUnknown) =
    grow_to!(_similar_for(c, @default_eltype(itr), itr, isz, nothing), itr)

#@ base/array.jl:858-873
function _collect(c, itr, ::EltypeUnknown, isz::Union{HasLength,HasShape})
    et = @default_eltype(itr)
    shp = _similar_shape(itr, isz)
    y = iterate(itr)
    if y === nothing
        return _similar_for(c, et, itr, isz, shp)
    end
    v1, st = y
    dest = _similar_for(c, typeof(v1), itr, isz, shp)
    # The typeassert gives inference a helping hand on the element type and dimensionality
    # (work-around for #28382)
    et′ = et <: Type ? Type : et
    RT = !(dest isa AbstractArray) ? Any :
         isconcretetype(et′) ? AbstractArray{et′, ndims(dest)} : AbstractArray{<:et′, ndims(dest)}
    collect_to_with_first!(dest, v1, itr, st)::RT
end

#@ base/array.jl:875-879
function collect_to_with_first!(dest::AbstractArray, v1, itr, st)
    i1 = first(LinearIndices(dest))
    dest[i1] = v1
    return collect_to!(dest, itr, i1+1, st)
end

#@ base/array.jl:881-884
function collect_to_with_first!(dest, v1, itr, st)
    push!(dest, v1)
    return grow_to!(dest, itr, st)
end

#@ base/array.jl:886-893
function setindex_widen_up_to(dest::AbstractArray{T}, el, i) where T
    @inline
    new = similar(dest, promote_typejoin(T, typeof(el)))
    f = first(LinearIndices(dest))
    copyto!(new, first(LinearIndices(new)), dest, f, i-f)
    @inbounds new[i] = el
    return new
end

#@ base/array.jl:895-912
function collect_to!(dest::AbstractArray{T}, itr, offs, st) where T
    # collect to dest array, checking the type of each result. if a result does not
    # match, widen the result type and re-dispatch.
    i = offs
    while true
        y = iterate(itr, st)
        y === nothing && break
        el, st = y
        if el isa T
            @inbounds dest[i] = el
            i += 1
        else
            new = setindex_widen_up_to(dest, el, i)
            return collect_to!(new, itr, i+1, st)
        end
    end
    return dest
end

#@ base/array.jl:914-920
function grow_to!(dest, itr)
    y = iterate(itr)
    y === nothing && return dest
    dest2 = empty(dest, typeof(y[1]))
    push!(dest2, y[1])
    grow_to!(dest2, itr, y[2])
end

#@ base/array.jl:922-933
function push_widen(dest, el)
    @inline
    new = sizehint!(empty(dest, promote_typejoin(eltype(dest), typeof(el))), length(dest))
    if new isa AbstractSet
        # TODO: merge back these two branches when copy! is re-enabled for sets/vectors
        union!(new, dest)
    else
        append!(new, dest)
    end
    push!(new, el)
    return new
end

#@ base/array.jl:935-949
function grow_to!(dest, itr, st)
    T = eltype(dest)
    y = iterate(itr, st)
    while y !== nothing
        el, st = y
        if el isa T
            push!(dest, el)
        else
            new = push_widen(dest, el)
            return grow_to!(new, itr, st)
        end
        y = iterate(itr, st)
    end
    return dest
end

#@ base/array.jl:972-972
function getindex end

#@ base/array.jl:974-978
function getindex(A::Array, i1::Int, i2::Int, I::Int...)
    @inline
    @boundscheck checkbounds(A, i1, i2, I...) # generally _to_linear_index requires bounds checking
    return @inbounds A[_to_linear_index(A, i1, i2, I...)]
end

# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarray.jl:16-16
convert(::Type{T}, a::T) where {T<:AbstractArray} = a

#@ base/abstractarray.jl:17-17
convert(::Type{AbstractArray{T}}, a::AbstractArray) where {T} = AbstractArray{T}(a)::AbstractArray{T}

#@ base/abstractarray.jl:18-18
convert(::Type{AbstractArray{T,N}}, a::AbstractArray{<:Any,N}) where {T,N} = AbstractArray{T,N}(a)::AbstractArray{T,N}

#@ base/abstractarray.jl:42-46
function size(t::AbstractArray, dim)
    d = Int(dim)::Int
    s = size(t)
    d <= length(s) ? s[d] : 1
end

#@ base/abstractarray.jl:79-82
function axes(A::AbstractArray{T,N}, d) where {T,N}
    @inline
    d::Integer <= N ? axes(A)[d] : OneTo(1)
end

#@ base/abstractarray.jl:100-103
function axes(A)
    @inline
    map(unchecked_oneto, size(A))
end

#@ base/abstractarray.jl:114-114
has_offset_axes() = false

#@ base/abstractarray.jl:115-115
has_offset_axes(A) = _any_tuple(x->Int(first(x))::Int != 1, false, axes(A)...)

#@ base/abstractarray.jl:116-116
has_offset_axes(A::AbstractVector) = Int(firstindex(A))::Int != 1 # improve performance of a common case (ranges)

#@ base/abstractarray.jl:117-117
has_offset_axes(::Colon) = false

#@ base/abstractarray.jl:118-118
has_offset_axes(::Array) = false

#@ base/abstractarray.jl:122-122
has_offset_axes(A, As...) = has_offset_axes(A) || has_offset_axes(As...)

#@ base/abstractarray.jl:135-135
require_one_based_indexing(A...) = !has_offset_axes(A...) || throw(ArgumentError("offset arrays are not supported but got an array with index other than 1"))

#@ base/abstractarray.jl:140-140
axes1(A::AbstractArray{<:Any,0}) = OneTo(1)

#@ base/abstractarray.jl:141-141
axes1(A::AbstractArray) = (@inline; axes(A)[1])

#@ base/abstractarray.jl:142-142
axes1(iter) = oneto(length(iter))

#@ base/abstractarray.jl:169-169
keys(a::AbstractArray) = CartesianIndices(axes(a))

#@ base/abstractarray.jl:170-170
keys(a::AbstractVector) = LinearIndices(a)

#@ base/abstractarray.jl:192-192
keytype(a::AbstractArray) = keytype(typeof(a))

#@ base/abstractarray.jl:193-193
keytype(::Type{Union{}}, slurp...) = eltype(Union{})

#@ base/abstractarray.jl:195-195
keytype(A::Type{<:AbstractArray}) = CartesianIndex{ndims(A)}

#@ base/abstractarray.jl:196-196
keytype(A::Type{<:AbstractVector}) = Int

#@ base/abstractarray.jl:198-198
valtype(a::AbstractArray) = valtype(typeof(a))

#@ base/abstractarray.jl:199-199
valtype(::Type{Union{}}, slurp...) = eltype(Union{})

#@ base/abstractarray.jl:217-217
valtype(A::Type{<:AbstractArray}) = eltype(A)

#@ base/abstractarray.jl:219-219
prevind(::AbstractArray, i::Integer) = Int(i)-1

#@ base/abstractarray.jl:220-220
nextind(::AbstractArray, i::Integer) = Int(i)+1

#@ base/abstractarray.jl:243-243
eltype(::Type) = Any

#@ base/abstractarray.jl:244-244
eltype(::Type{Bottom}, slurp...) = throw(ArgumentError("Union{} does not have elements"))

#@ base/abstractarray.jl:245-245
eltype(x) = eltype(typeof(x))

#@ base/abstractarray.jl:246-246
eltype(::Type{<:AbstractArray{E}}) where {E} = @isdefined(E) ? E : Any

#@ base/abstractarray.jl:261-261
elsize(A::AbstractArray) = elsize(typeof(A))

#@ base/abstractarray.jl:278-278
ndims(::AbstractArray{T,N}) where {T,N} = N::Int

#@ base/abstractarray.jl:279-279
ndims(::Type{<:AbstractArray{<:Any,N}}) where {N} = N::Int

#@ base/abstractarray.jl:280-280
ndims(::Type{Union{}}, slurp...) = throw(ArgumentError("Union{} does not have elements"))

#@ base/abstractarray.jl:322-322
eachindex(itrs...) = keys(itrs...)

#@ base/abstractarray.jl:325-325
eachindex(A::AbstractVector) = (@inline(); axes1(A))

#@ base/abstractarray.jl:329-329
_join_comma_and(indsA, indsB) = LazyString(indsA, " and ", indsB)

#@ base/abstractarray.jl:330-330
_join_comma_and(indsA, indsB, indsC...) = LazyString(indsA, ", ", _join_comma_and(indsB, indsC...))

#@ base/abstractarray.jl:331-335
@noinline function throw_eachindex_mismatch_indices(indices_str, indsA, indsBs::Vararg{Any,N}) where {N}
    throw(DimensionMismatch(
            LazyString("all inputs to eachindex must have the same ", indices_str, ", got ",
                _join_comma_and(indsA, indsBs...))))
end

#@ base/abstractarray.jl:384-384
eachindex(A::AbstractArray) = (@inline(); eachindex(IndexStyle(A), A))

#@ base/abstractarray.jl:386-389
function eachindex(A::AbstractArray, B::AbstractArray)
    @inline
    eachindex(IndexStyle(A,B), A, B)
end

#@ base/abstractarray.jl:390-393
function eachindex(A::AbstractArray, B::AbstractArray...)
    @inline
    eachindex(IndexStyle(A,B...), A, B...)
end

#@ base/abstractarray.jl:394-394
eachindex(::IndexLinear, A::Union{Array, Memory}) = unchecked_oneto(length(A))

#@ base/abstractarray.jl:395-395
eachindex(::IndexLinear, A::AbstractArray) = (@inline; oneto(length(A)))

#@ base/abstractarray.jl:396-396
eachindex(::IndexLinear, A::AbstractVector) = (@inline; axes1(A))

#@ base/abstractarray.jl:397-404
function eachindex(::IndexLinear, A::AbstractArray, B::AbstractArray...)
    @inline
    indsA = eachindex(IndexLinear(), A)
    indsBs = map(X -> eachindex(IndexLinear(), X), B)
    all(==(indsA), indsBs) ||
        throw_eachindex_mismatch_indices("indices", indsA, indsBs...)
    indsA
end

#@ base/abstractarray.jl:407-407
keys(s::IndexStyle, A::AbstractArray, B::AbstractArray...) = eachindex(s, A, B...)

#@ base/abstractarray.jl:429-429
lastindex(a::AbstractArray) = (@inline; last(eachindex(IndexLinear(), a)))

#@ base/abstractarray.jl:430-430
lastindex(a, d) = (@inline; last(axes(a, d)))

#@ base/abstractarray.jl:452-452
firstindex(a::AbstractArray) = (@inline; first(eachindex(IndexLinear(), a)))

#@ base/abstractarray.jl:453-453
firstindex(a, d) = (@inline; first(axes(a, d)))

#@ base/abstractarray.jl:455-455
@propagate_inbounds first(a::AbstractArray) = a[first(eachindex(a))]

#@ base/abstractarray.jl:505-505
first(itr, n::Integer) = collect(Iterators.take(itr, n))

#@ base/abstractarray.jl:507-510
function first(v::AbstractVector, n::Integer)
    n < 0 && throw(ArgumentError("Number of elements must be non-negative"))
    v[range(begin, length=min(n, checked_length(v)))]
end

#@ base/abstractarray.jl:530-530
last(a) = a[end]

#@ base/abstractarray.jl:555-555
last(itr, n::Integer) = reverse!(collect(Iterators.take(Iterators.reverse(itr), n)))

#@ base/abstractarray.jl:557-560
function last(v::AbstractVector, n::Integer)
    n < 0 && throw(ArgumentError("Number of elements must be non-negative"))
    v[range(stop=lastindex(v), length=min(n, checked_length(v)))]
end

#@ base/abstractarray.jl:577-577
function strides end

#@ base/abstractarray.jl:597-607
function stride(A::AbstractArray, k::Integer)
    st = strides(A)
    k ≤ ndims(A) && return st[k]
    ndims(A) == 0 && return 1
    sz = size(A)
    s = st[1] * sz[1]
    for i in 2:ndims(A)
        s += st[i] * sz[i]
    end
    return s
end

#@ base/abstractarray.jl:609-609
@inline size_to_strides(s, d, sz...) = (s, size_to_strides(s * d, sz...)...)

#@ base/abstractarray.jl:610-610
size_to_strides(s, d) = (s,)

#@ base/abstractarray.jl:611-611
size_to_strides(s) = ()

#@ base/abstractarray.jl:613-616
function isstored(A::AbstractArray{<:Any,N}, I::Vararg{Integer,N}) where {N}
    @boundscheck checkbounds(A, I...)
    return true
end

#@ base/abstractarray.jl:619-625
function trailingsize(A, n)
    s = 1
    for i=n:ndims(A)
        s *= size(A,i)
    end
    return s
end

#@ base/abstractarray.jl:682-685
function checkbounds(::Type{Bool}, A::AbstractArray, I...)
    @inline
    checkbounds_indices(Bool, axes(A), I)
end

#@ base/abstractarray.jl:690-693
function checkbounds(::Type{Bool}, A::AbstractArray, i)
    @inline
    return checkindex(Bool, eachindex(IndexLinear(), A), i)
end

#@ base/abstractarray.jl:722-726
function checkbounds_indices(::Type{Bool}, inds::Tuple, I::Tuple{Any, Vararg})
    @inline
    return checkindex(Bool, get(inds, 1, OneTo(1)), I[1])::Bool &
        checkbounds_indices(Bool, safe_tail(inds), tail(I))
end

#@ base/abstractarray.jl:728-728
checkbounds_indices(::Type{Bool}, inds::Tuple, ::Tuple{}) = (@inline; all(x->length(x)==1, inds))

#@ base/abstractarray.jl:750-750
checkindex(::Type{Bool}, inds, i) = throw(ArgumentError(LazyString("unable to check bounds for indices of type ", typeof(i))))

#@ base/abstractarray.jl:751-751
checkindex(::Type{Bool}, inds::AbstractUnitRange, i::Real) = (first(inds) <= i) & (i <= last(inds))

#@ base/abstractarray.jl:753-753
checkindex(::Type{Bool}, inds::OneTo{T}, i::T) where {T<:BitInteger} = unsigned(i -% one(i)) < unsigned(last(inds))

#@ base/abstractarray.jl:754-754
checkindex(::Type{Bool}, inds::AbstractUnitRange, ::Colon) = true

#@ base/abstractarray.jl:756-757
checkindex(::Type{Bool}, inds::AbstractUnitRange, i::AbstractRange) =
    isempty(i) | (checkindex(Bool, inds, first(i)) & checkindex(Bool, inds, last(i)))

#@ base/abstractarray.jl:762-769
function checkindex(::Type{Bool}, inds, I::AbstractArray)
    @inline
    b = true
    for i in I
        b &= checkindex(Bool, inds, i)
    end
    b
end

#@ base/abstractarray.jl:819-819
similar(a::AbstractArray{T}) where {T}                             = similar(a, T)

#@ base/abstractarray.jl:820-820
similar(a::AbstractArray, ::Type{T}) where {T}                     = similar(a, T, axes(a))

#@ base/abstractarray.jl:821-821
similar(a::AbstractArray{T}, dims::Tuple) where {T}                = similar(a, T, dims)

#@ base/abstractarray.jl:836-836
to_shape(::Tuple{}) = ()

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

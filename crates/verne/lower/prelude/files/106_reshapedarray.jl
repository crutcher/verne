# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reshapedarray.jl:5-9
struct ReshapedArray{T,N,P<:AbstractArray,MI<:Tuple{Vararg{SignedMultiplicativeInverse{Int}}}} <: AbstractArray{T,N}
    parent::P
    dims::NTuple{N,Int}
    mi::MI
end

#@ base/reshapedarray.jl:10-10
ReshapedArray(parent::AbstractArray{T}, dims::NTuple{N,Int}, mi) where {T,N} = ReshapedArray{T,N,typeof(parent),typeof(mi)}(parent, dims, mi)

#@ base/reshapedarray.jl:15-17
struct ReshapedIndex{T}
    parentindex::T
end

#@ base/reshapedarray.jl:19-20
@noinline throw_dmrsa(dims, len) =
    throw(DimensionMismatch(LazyString("new dimensions ", dims, " must be consistent with array length ", len)))

#@ base/reshapedarray.jl:24-32
@eval function reshape(a::Array{T,M}, dims::NTuple{N,Int}) where {T,N,M}
    len = Core.checked_dims(dims...) # make sure prod(dims) doesn't overflow (and because of the comparison to length(a))
    if len != length(a)
        throw_dmrsa(dims, length(a))
    end
    ref = a.ref
    # or we could use `a = Array{T,N}(undef, ntuple(i->0, Val(N))); a.ref = ref; a.size = dims; return a` here to avoid the eval
    return $(Expr(:new, :(Array{T,N}), :ref, :dims))
end

#@ base/reshapedarray.jl:36-43
function reshape!(a::Array{T,N}, dims::NTuple{N,Int}) where {T,N}
    len = Core.checked_dims(dims...) # make sure prod(dims) doesn't overflow (and because of the comparison to length(a))
    if len != length(a)
        throw_dmrsa(dims, length(a))
    end
    setfield!(a, :size, dims)
    return a
end

#@ base/reshapedarray.jl:102-102
reshape(parent::AbstractArray, dims::IntOrInd...) = reshape(parent, dims)

#@ base/reshapedarray.jl:103-103
reshape(parent::AbstractArray, shp::Tuple{Union{Integer,AbstractOneTo}, Vararg{Union{Integer,AbstractOneTo}}}) = reshape(parent, to_shape(shp))

#@ base/reshapedarray.jl:106-106
reshape(parent::AbstractArray, shp::Tuple{Union{Integer,OneTo}, Vararg{Union{Integer,OneTo}}}) = reshape(parent, to_shape(shp))

#@ base/reshapedarray.jl:107-107
reshape(parent::AbstractArray, dims::Tuple{Integer, Vararg{Integer}}) = reshape(parent, map(Int, dims))

#@ base/reshapedarray.jl:108-108
reshape(parent::AbstractArray, dims::Dims)        = _reshape(parent, dims)

#@ base/reshapedarray.jl:111-111
reshape(parent::AbstractVector, ::Colon) = parent

#@ base/reshapedarray.jl:112-112
reshape(parent::AbstractVector, ::Tuple{Colon}) = parent

#@ base/reshapedarray.jl:113-113
reshape(parent::AbstractArray, dims::Int...) = reshape(parent, dims)

#@ base/reshapedarray.jl:114-114
reshape(parent::AbstractArray, dims::Integer...) = reshape(parent, dims)

#@ base/reshapedarray.jl:115-115
reshape(parent::AbstractArray, dims::Union{Integer,Colon}...) = reshape(parent, dims)

#@ base/reshapedarray.jl:116-116
reshape(parent::AbstractArray, dims::Tuple{Vararg{Union{Integer,Colon}}}) = reshape(parent, _reshape_uncolon(parent, dims))

#@ base/reshapedarray.jl:118-119
@noinline throw1(dims) = throw(DimensionMismatch(LazyString("new dimensions ", dims,
        " may have at most one omitted dimension specified by `Colon()`")))

#@ base/reshapedarray.jl:120-121
@noinline throw2(lenA, dims) = throw(DimensionMismatch(string("array size ", lenA,
    " must be divisible by the product of the new dimensions ", dims)))

#@ base/reshapedarray.jl:123-131
@inline function _reshape_uncolon(A, _dims::Tuple{Vararg{Union{Integer, Colon}}})
    # promote the dims to `Int` at least
    dims = map(x -> x isa Colon ? x : promote_type(typeof(x), Int)(x), _dims)
    pre = _before_colon(dims...)
    post = _after_colon(dims...)
    _any_colon(post...) && throw1(dims)
    len = length(A)
    _reshape_uncolon_computesize(len, dims, pre, post)
end

#@ base/reshapedarray.jl:132-142
@inline function _reshape_uncolon_computesize(len::Int, dims, pre::Tuple{Vararg{Int}}, post::Tuple{Vararg{Int}})
    sz = if iszero(len)
        0
    else
        let pr = Core.checked_dims(pre..., post...)  # safe product
            quo = _reshape_uncolon_computesize_nonempty(len, dims, pr)
            convert(Int, quo)
        end
    end
    (pre..., sz, post...)
end

#@ base/reshapedarray.jl:143-151
@inline function _reshape_uncolon_computesize(len, dims, pre, post)
    pr = prod((pre..., post...))
    sz = if iszero(len)
        promote(len, pr)[1] # zero of the correct type
    else
        _reshape_uncolon_computesize_nonempty(len, dims, pr)
    end
    (pre..., sz, post...)
end

#@ base/reshapedarray.jl:152-157
@inline function _reshape_uncolon_computesize_nonempty(len, dims, pr)
    iszero(pr) && throw2(len, dims)
    (quo, rem) = divrem(len, pr)
    iszero(rem) || throw2(len, dims)
    quo
end

#@ base/reshapedarray.jl:158-158
@inline _any_colon() = false

#@ base/reshapedarray.jl:159-159
@inline _any_colon(dim::Colon, tail...) = true

#@ base/reshapedarray.jl:160-160
@inline _any_colon(dim::Any, tail...) = _any_colon(tail...)

#@ base/reshapedarray.jl:161-161
@inline _before_colon(dim::Any, tail...) = (dim, _before_colon(tail...)...)

#@ base/reshapedarray.jl:162-162
@inline _before_colon(dim::Colon, tail...) = ()

#@ base/reshapedarray.jl:163-163
@inline _after_colon(dim::Any, tail...) =  _after_colon(tail...)

#@ base/reshapedarray.jl:164-164
@inline _after_colon(dim::Colon, tail...) = tail

#@ base/reshapedarray.jl:166-166
reshape(parent::AbstractArray{T,N}, ndims::Val{N}) where {T,N} = parent

#@ base/reshapedarray.jl:167-169
function reshape(parent::AbstractArray, ndims::Val{N}) where N
    reshape(parent, rdims(Val(N), axes(parent)))
end

#@ base/reshapedarray.jl:174-174
rdims_trailing(l, inds...) = length(l) * rdims_trailing(inds...)

#@ base/reshapedarray.jl:175-175
rdims_trailing(l) = length(l)

#@ base/reshapedarray.jl:176-176
rdims(out::Val{N}, inds::Tuple) where {N} = rdims(ntuple(Returns(OneTo(1)), Val(N)), inds)

#@ base/reshapedarray.jl:177-177
rdims(out::Tuple{}, inds::Tuple{}) = () # N == 0, M == 0

#@ base/reshapedarray.jl:178-178
rdims(out::Tuple{}, inds::Tuple{Any}) = ()

#@ base/reshapedarray.jl:179-179
rdims(out::Tuple{}, inds::NTuple{M,Any}) where {M} = ()

#@ base/reshapedarray.jl:180-180
rdims(out::Tuple{Any}, inds::Tuple{}) = out # N == 1, M == 0

#@ base/reshapedarray.jl:181-181
rdims(out::NTuple{N,Any}, inds::Tuple{}) where {N} = out # N > 1, M == 0

#@ base/reshapedarray.jl:182-182
rdims(out::Tuple{Any}, inds::Tuple{Any}) = inds # N == 1, M == 1

#@ base/reshapedarray.jl:183-183
rdims(out::Tuple{Any}, inds::NTuple{M,Any}) where {M} = (oneto(rdims_trailing(inds...)),) # N == 1, M > 1

#@ base/reshapedarray.jl:184-184
rdims(out::NTuple{N,Any}, inds::NTuple{N,Any}) where {N} = inds # N > 1, M == N

#@ base/reshapedarray.jl:185-185
rdims(out::NTuple{N,Any}, inds::NTuple{M,Any}) where {N,M} = (first(inds), rdims(tail(out), tail(inds))...) # N > 1, M > 1, M != N

#@ base/reshapedarray.jl:189-189
_reshape(parent::Vector, dims::Dims{1}) = parent

#@ base/reshapedarray.jl:190-190
_reshape(parent::Array, dims::Dims{1}) = reshape(parent, dims)

#@ base/reshapedarray.jl:191-191
_reshape(parent::Array, dims::Dims) = reshape(parent, dims)

#@ base/reshapedarray.jl:194-199
function _reshape(v::AbstractVector, dims::Dims{1})
    require_one_based_indexing(v)
    len = dims[1]
    len == length(v) || _throw_dmrs(length(v), "length", len)
    v
end

#@ base/reshapedarray.jl:201-205
function _reshape(parent::AbstractArray, dims::Dims)
    n = length(parent)
    Core.checked_dims(dims...) == n || _throw_dmrs(n, "size", dims)
    __reshape((parent, IndexStyle(parent)), dims)
end

#@ base/reshapedarray.jl:207-209
@noinline function _throw_dmrs(n, str, dims)
    throw(DimensionMismatch("parent has $n elements, which is incompatible with $str $dims ($(prod(dims)) elements)"))
end

#@ base/reshapedarray.jl:212-212
_reshape(v::ReshapedArray{<:Any,1}, dims::Dims{1}) = _reshape(v.parent, dims)

#@ base/reshapedarray.jl:213-213
_reshape(R::ReshapedArray, dims::Dims) = _reshape(R.parent, dims)

#@ base/reshapedarray.jl:215-221
function __reshape(p::Tuple{AbstractArray,IndexStyle}, dims::Dims)
    parent = p[1]
    szs = front(size(parent))
    szs1 = map(s -> max(1, Int(s)), szs) # for resizing empty arrays
    mi = map(SignedMultiplicativeInverse, szs1)
    ReshapedArray(parent, dims, mi)
end

#@ base/reshapedarray.jl:223-226
function __reshape(p::Tuple{AbstractArray{<:Any,0},IndexCartesian}, dims::Dims)
    parent = p[1]
    ReshapedArray(parent, dims, ())
end

#@ base/reshapedarray.jl:228-231
function __reshape(p::Tuple{AbstractArray,IndexLinear}, dims::Dims)
    parent = p[1]
    ReshapedArray(parent, dims, ())
end

#@ base/reshapedarray.jl:233-233
size(A::ReshapedArray) = A.dims

#@ base/reshapedarray.jl:234-234
length(A::ReshapedArray) = length(parent(A))

#@ base/reshapedarray.jl:235-235
similar(A::ReshapedArray, eltype::Type, dims::Dims) = similar(parent(A), eltype, dims)

#@ base/reshapedarray.jl:236-236
similar(::Type{TA}, dims::Dims) where {T,N,P,TA<:ReshapedArray{T,N,P}} = similar(P, dims)

#@ base/reshapedarray.jl:238-238
parent(A::ReshapedArray) = A.parent

#@ base/reshapedarray.jl:239-239
parentindices(A::ReshapedArray) = map(oneto, size(parent(A)))

#@ base/reshapedarray.jl:240-240
elsize(::Type{<:ReshapedArray{<:Any,<:Any,P}}) where {P} = elsize(P)

#@ base/reshapedarray.jl:242-242
unaliascopy(A::ReshapedArray) = typeof(A)(unaliascopy(A.parent), A.dims, A.mi)

#@ base/reshapedarray.jl:243-243
dataids(A::ReshapedArray) = dataids(A.parent)

#@ base/reshapedarray.jl:245-245
mightalias(A::ReshapedArray, B::ReshapedArray) = mightalias(parent(A), parent(B))

#@ base/reshapedarray.jl:247-247
mightalias(A::ReshapedArray, B::SubArray) = mightalias(parent(A), B)

#@ base/reshapedarray.jl:248-248
mightalias(A::SubArray, B::ReshapedArray) = mightalias(A, parent(B))

#@ base/reshapedarray.jl:250-250
@inline ind2sub_rs(ax, ::Tuple{}, i::Int) = (i,)

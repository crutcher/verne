# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/multidimensional.jl:75-78
    struct CartesianIndex{N} <: AbstractCartesianIndex{N}
        I::NTuple{N,Int}
        CartesianIndex{N}(index::NTuple{N,Integer}) where {N} = new(index)
    end

#@ base/multidimensional.jl:80-80
    CartesianIndex(index::NTuple{N,Integer}) where {N} = CartesianIndex{N}(index)

#@ base/multidimensional.jl:81-81
    CartesianIndex(index::Integer...) = CartesianIndex(index)

#@ base/multidimensional.jl:82-82
    CartesianIndex{N}(index::Vararg{Integer,N}) where {N} = CartesianIndex{N}(index)

#@ base/multidimensional.jl:84-84
    CartesianIndex{N}(index::Tuple) where {N} = CartesianIndex{N}(fill_to_length(index, 1, Val(N)))

#@ base/multidimensional.jl:85-85
    CartesianIndex{N}(index::Integer...) where {N} = CartesianIndex{N}(index)

#@ base/multidimensional.jl:86-86
    CartesianIndex{N}() where {N} = CartesianIndex{N}(())

#@ base/multidimensional.jl:88-88
    CartesianIndex{N}(index::CartesianIndex{N}) where {N} = index

#@ base/multidimensional.jl:101-101
    length(::CartesianIndex{N}) where {N} = N

#@ base/multidimensional.jl:102-102
    length(::Type{CartesianIndex{N}}) where {N} = N

#@ base/multidimensional.jl:105-105
    getindex(index::CartesianIndex, i::Integer) = index.I[i]

#@ base/multidimensional.jl:106-106
    firstindex(index::CartesianIndex) = firstindex(index.I)

#@ base/multidimensional.jl:107-107
    lastindex(index::CartesianIndex) = lastindex(index.I)

#@ base/multidimensional.jl:108-108
    Base.get(A::AbstractArray, I::CartesianIndex, default) = get(A, I.I, default)

#@ base/multidimensional.jl:109-109
    eltype(::Type{T}) where {T<:CartesianIndex} = eltype(fieldtype(T, :I))

#@ base/multidimensional.jl:112-112
    Tuple(index::CartesianIndex) = index.I

#@ base/multidimensional.jl:114-114
    Base.setindex(x::CartesianIndex,i,j) = CartesianIndex(Base.setindex(Tuple(x),i,j))

#@ base/multidimensional.jl:117-117
    Base.:(==)(a::CartesianIndex{N}, b::CartesianIndex{N}) where N = a.I == b.I

#@ base/multidimensional.jl:120-120
    zero(::CartesianIndex{N}) where {N} = zero(CartesianIndex{N})

#@ base/multidimensional.jl:121-121
    zero(::Type{CartesianIndex{N}}) where {N} = CartesianIndex(ntuple(Returns(0), Val(N)))

#@ base/multidimensional.jl:122-122
    oneunit(::CartesianIndex{N}) where {N} = oneunit(CartesianIndex{N})

#@ base/multidimensional.jl:123-123
    oneunit(::Type{CartesianIndex{N}}) where {N} = CartesianIndex(ntuple(Returns(1), Val(N)))

#@ base/multidimensional.jl:126-126
    @inline (+)(index::CartesianIndex) = index

#@ base/multidimensional.jl:127-128
    @inline (-)(index::CartesianIndex{N}) where {N} =
        CartesianIndex{N}(map(-, index.I))

#@ base/multidimensional.jl:129-130
    @inline (+)(index1::CartesianIndex{N}, index2::CartesianIndex{N}) where {N} =
        CartesianIndex{N}(map(+, index1.I, index2.I))

#@ base/multidimensional.jl:131-132
    @inline (-)(index1::CartesianIndex{N}, index2::CartesianIndex{N}) where {N} =
        CartesianIndex{N}(map(-, index1.I, index2.I))

#@ base/multidimensional.jl:133-134
    @inline min(index1::CartesianIndex{N}, index2::CartesianIndex{N}) where {N} =
        CartesianIndex{N}(map(min, index1.I, index2.I))

#@ base/multidimensional.jl:135-136
    @inline max(index1::CartesianIndex{N}, index2::CartesianIndex{N}) where {N} =
        CartesianIndex{N}(map(max, index1.I, index2.I))

#@ base/multidimensional.jl:138-138
    @inline (*)(a::Integer, index::CartesianIndex{N}) where {N} = CartesianIndex{N}(map(x->a*x, index.I))

#@ base/multidimensional.jl:139-139
    @inline (*)(index::CartesianIndex, a::Integer) = *(a,index)

#@ base/multidimensional.jl:142-142
    isless(I1::CartesianIndex{N}, I2::CartesianIndex{N}) where {N} = isless(reverse(I1.I), reverse(I2.I))

#@ base/multidimensional.jl:145-145
    convert(::Type{T}, index::CartesianIndex{1}) where {T<:Number} = convert(T, index[1])

#@ base/multidimensional.jl:146-146
    convert(::Type{T}, index::CartesianIndex) where {T<:Tuple} = convert(T, index.I)

#@ base/multidimensional.jl:149-149
    const cartindexhash_seed = UInt == UInt64 ? 0xd60ca92f8284b8b0 : 0xf2ea7c2e

#@ base/multidimensional.jl:150-156
    function Base.hash(ci::CartesianIndex, h::UInt)
        h ⊻= cartindexhash_seed
        for i in ci.I
            h = hash(i, h)
        end
        return h
    end

#@ base/multidimensional.jl:159-164
    function Base.nextind(a::AbstractArray{<:Any,N}, i::CartesianIndex{N}) where {N}
        iter = CartesianIndices(axes(a))
        # might overflow
        I = inc(i.I, iter.indices)
        return I
    end

#@ base/multidimensional.jl:165-170
    function Base.prevind(a::AbstractArray{<:Any,N}, i::CartesianIndex{N}) where {N}
        iter = CartesianIndices(axes(a))
        # might underflow
        I = dec(i.I, iter.indices)
        return I
    end

#@ base/multidimensional.jl:172-172
    Base._ind2sub(t::Tuple, ind::CartesianIndex) = Tuple(ind)

#@ base/multidimensional.jl:176-177
    Base.iterate(::CartesianIndex) =
        error("iteration is deliberately unsupported for CartesianIndex. Use `I` rather than `I...`, or use `Tuple(I)...`")

#@ base/multidimensional.jl:180-182
    Base.range_start_step_length(start::CartesianIndex, step::CartesianIndex, len::Integer) =
        error("range with a specified length is deliberately unsupported for CartesianIndex arguments."*
            " Use StepRangeLen($start, $step, $len) to construct this range")

#@ base/multidimensional.jl:192-192
    Base.in(x::CartesianIndex, r::AbstractRange{<:CartesianIndex}) = false

#@ base/multidimensional.jl:193-208
    function Base.in(x::CartesianIndex{N}, r::AbstractRange{CartesianIndex{N}}) where {N}
        isempty(r) && return false
        f, st, l = first(r), step(r), last(r)
        # The n-th element of the range is a CartesianIndex
        # whose elements are the n-th along each dimension
        # Find the first dimension along which the index is changing,
        # so that n may be uniquely determined
        for i in 1:N
            iszero(st[i]) && continue
            n = findfirst(==(x[i]), f[i]:st[i]:l[i])
            isnothing(n) && return false
            return r[n] == x
        end
        # if the step is zero, the elements are identical, so compare with the first
        return x == f
    end

#@ base/multidimensional.jl:211-211
    const OrdinalRangeInt = OrdinalRange{Int, Int}

#@ base/multidimensional.jl:294-296
    struct CartesianIndices{N,R<:NTuple{N,OrdinalRangeInt}} <: AbstractArray{CartesianIndex{N},N}
        indices::R
    end

#@ base/multidimensional.jl:298-298
    CartesianIndices(::Tuple{}) = CartesianIndices{0,typeof(())}(())

#@ base/multidimensional.jl:299-302
    function CartesianIndices(inds::NTuple{N,OrdinalRange{<:Integer, <:Integer}}) where {N}
        indices = map(r->convert(OrdinalRangeInt, r), inds)
        CartesianIndices{N, typeof(indices)}(indices)
    end

#@ base/multidimensional.jl:304-304
    CartesianIndices(index::CartesianIndex) = CartesianIndices(index.I)

#@ base/multidimensional.jl:305-306
    CartesianIndices(inds::NTuple{N,Union{<:Integer,OrdinalRange{<:Integer}}}) where {N} =
        CartesianIndices(map(_convert2ind, inds))

#@ base/multidimensional.jl:308-308
    CartesianIndices(A::AbstractArray) = CartesianIndices(axes(A))

#@ base/multidimensional.jl:319-319
    _xform_index(i) = i

#@ base/multidimensional.jl:320-320
    _xform_index(i::OneTo) = i.stop

#@ base/multidimensional.jl:349-350
    (:)(I::CartesianIndex{N}, J::CartesianIndex{N}) where N =
        CartesianIndices(map((i,j) -> i:j, Tuple(I), Tuple(J)))

#@ base/multidimensional.jl:351-352
    (:)(I::CartesianIndex{N}, S::CartesianIndex{N}, J::CartesianIndex{N}) where N =
        CartesianIndices(map((i,s,j) -> i:s:j, Tuple(I), Tuple(S), Tuple(J)))

#@ base/multidimensional.jl:354-355
    promote_rule(::Type{CartesianIndices{N,R1}}, ::Type{CartesianIndices{N,R2}}) where {N,R1,R2} =
        CartesianIndices{N,Base.indices_promote_type(R1,R2)}

#@ base/multidimensional.jl:358-361 made 359 in IteratorsMD
(convert(::Type{NTuple{N, OrdinalRange{Int64, Int64}}}, R::CartesianIndices{N}) where N) = map((x->convert(OrdinalRange{Int64, Int64}, x)), R.indices)

#@ base/multidimensional.jl:358-361 made 359 in IteratorsMD
(convert(::Type{NTuple{N, StepRange{Int64, Int64}}}, R::CartesianIndices{N}) where N) = map((x->convert(StepRange{Int64, Int64}, x)), R.indices)

#@ base/multidimensional.jl:358-361 made 359 in IteratorsMD
(convert(::Type{NTuple{N, AbstractUnitRange{Int64}}}, R::CartesianIndices{N}) where N) = map((x->convert(AbstractUnitRange{Int64}, x)), R.indices)

#@ base/multidimensional.jl:362-363
    convert(::Type{NTuple{N,AbstractUnitRange}}, R::CartesianIndices{N}) where {N} =
        convert(NTuple{N,AbstractUnitRange{Int}}, R)

#@ base/multidimensional.jl:364-365
    convert(::Type{NTuple{N,UnitRange{Int}}}, R::CartesianIndices{N}) where {N} =
        UnitRange{Int}.(convert(NTuple{N,AbstractUnitRange}, R))

#@ base/multidimensional.jl:366-367
    convert(::Type{NTuple{N,UnitRange}}, R::CartesianIndices{N}) where {N} =
        UnitRange.(convert(NTuple{N,AbstractUnitRange}, R))

#@ base/multidimensional.jl:368-369
    convert(::Type{Tuple{Vararg{AbstractUnitRange{Int}}}}, R::CartesianIndices{N}) where {N} =
        convert(NTuple{N,AbstractUnitRange{Int}}, R)

#@ base/multidimensional.jl:370-371
    convert(::Type{Tuple{Vararg{AbstractUnitRange}}}, R::CartesianIndices) =
        convert(Tuple{Vararg{AbstractUnitRange{Int}}}, R)

#@ base/multidimensional.jl:372-373
    convert(::Type{Tuple{Vararg{UnitRange{Int}}}}, R::CartesianIndices{N}) where {N} =
        convert(NTuple{N,UnitRange{Int}}, R)

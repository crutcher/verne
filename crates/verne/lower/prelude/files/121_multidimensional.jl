# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/multidimensional.jl:374-375
    convert(::Type{Tuple{Vararg{UnitRange}}}, R::CartesianIndices) =
        convert(Tuple{Vararg{UnitRange{Int}}}, R)

#@ base/multidimensional.jl:377-378
    convert(::Type{CartesianIndices{N,R}}, inds::CartesianIndices{N}) where {N,R} =
        CartesianIndices(convert(R, inds.indices))::CartesianIndices{N,R}

#@ base/multidimensional.jl:381-382
    Base.:(==)(a::CartesianIndices{N}, b::CartesianIndices{N}) where N =
        all(map(==, a.indices, b.indices))

#@ base/multidimensional.jl:383-383
    Base.:(==)(a::CartesianIndices, b::CartesianIndices) = false

#@ base/multidimensional.jl:386-386
    Base.axes(iter::CartesianIndices{N,R}) where {N,R} = map(Base.axes1, iter.indices)

#@ base/multidimensional.jl:387-387
    Base.has_offset_axes(iter::CartesianIndices) = Base.has_offset_axes(iter.indices...)

#@ base/multidimensional.jl:388-393
    @propagate_inbounds function isassigned(iter::CartesianIndices{N,R}, I::Vararg{Int, N}) where {N,R}
        for i in 1:N
            isassigned(iter.indices[i], I[i]) || return false
        end
        return true
    end

#@ base/multidimensional.jl:396-398
    @inline function Base.getindex(iter::CartesianIndices{0,R}) where {R}
        CartesianIndex()
    end

#@ base/multidimensional.jl:399-407
    @inline function Base.getindex(iter::CartesianIndices{N,R}, I::Vararg{Int, N}) where {N,R}
        # Eagerly do boundscheck before calculating each item of the CartesianIndex so that
        # we can pass `@inbounds` hint to inside the map and generates more efficient SIMD codes (#42115)
        @boundscheck checkbounds(iter, I...)
        index = map(iter.indices, I) do r, i
            @inbounds getindex(r, i)
        end
        CartesianIndex(index)
    end

#@ base/multidimensional.jl:412-419
    @inline function Base.getindex(iter::CartesianIndices{N,R},
        I::Vararg{Union{OrdinalRange{<:Integer, <:Integer}, Colon}, N}) where {N,R}
        @boundscheck checkbounds(iter, I...)
        indices = map(iter.indices, I) do r, i
            @inbounds getindex(r, i)
        end
        CartesianIndices(indices)
    end

#@ base/multidimensional.jl:420-423
    @propagate_inbounds function Base.getindex(iter::CartesianIndices{N},
        C::CartesianIndices{N}) where {N}
        getindex(iter, C.indices...)
    end

#@ base/multidimensional.jl:427-429
    @propagate_inbounds function Base.view(c::CartesianIndices{N}, r::Vararg{Union{OrdinalRange{<:Integer, <:Integer}, Colon},N}) where {N}
        getindex(c, r...)
    end

#@ base/multidimensional.jl:430-432
    @propagate_inbounds function Base.view(c::CartesianIndices{N}, C::CartesianIndices{N}) where {N}
        getindex(c, C)
    end

#@ base/multidimensional.jl:434-434
    eachindex(::IndexCartesian, A::AbstractArray) = CartesianIndices(axes(A))

#@ base/multidimensional.jl:436-442
    @inline function eachindex(::IndexCartesian, A::AbstractArray, B::AbstractArray...)
        axsA = axes(A)
        axsBs = map(axes, B)
        all(==(axsA), axsBs) ||
            Base.throw_eachindex_mismatch_indices("axes", axsA, axsBs...)
        CartesianIndices(axsA)
    end

#@ base/multidimensional.jl:444-450
    @inline function iterate(iter::CartesianIndices)
        iterfirst = first(iter)
        if !all(map(in, iterfirst.I, iter.indices))
            return nothing
        end
        iterfirst, iterfirst
    end

#@ base/multidimensional.jl:451-455
    @inline function iterate(iter::CartesianIndices, state::CartesianIndex)
        valid, I = __inc(state.I, iter.indices)
        valid || return nothing
        return CartesianIndex(I...), CartesianIndex(I...)
    end

#@ base/multidimensional.jl:458-461
    @inline function inc(state, indices)
        _, I = __inc(state, indices)
        return CartesianIndex(I...)
    end

#@ base/multidimensional.jl:467-467
    __inc(::Tuple{}, ::Tuple{}) = false, ()

#@ base/multidimensional.jl:468-473
    @inline function __inc(state::Tuple{Int}, indices::Tuple{OrdinalRangeInt})
        rng = indices[1]
        I = state[1] +% step(rng)
        valid = state[1] != last(rng)
        return valid, (I,)
    end

#@ base/multidimensional.jl:474-482
    @inline function __inc(state::Tuple{Int,Int,Vararg{Int}}, indices::Tuple{OrdinalRangeInt,OrdinalRangeInt,Vararg{OrdinalRangeInt}})
        rng = indices[1]
        if state[1] != last(rng)
            I = state[1] + step(rng)
            return true, (I, tail(state)...)
        end
        valid, Itail = __inc(tail(state), tail(indices))
        return valid, (first(rng), Itail...)
    end

#@ base/multidimensional.jl:487-487
    size(iter::CartesianIndices) = map(length, iter.indices)

#@ base/multidimensional.jl:490-490
    Base.step(iter::CartesianIndices) = CartesianIndex(map(step, iter.indices))

#@ base/multidimensional.jl:492-492
    first(iter::CartesianIndices) = CartesianIndex(map(first, iter.indices))

#@ base/multidimensional.jl:493-493
    last(iter::CartesianIndices)  = CartesianIndex(map(last, iter.indices))

#@ base/multidimensional.jl:496-499
    @inline function to_indices(A, inds, I::Tuple{CartesianIndices{N}, Vararg}) where N
        _, indstail = split(inds, Val(N))
        (map(Fix1(to_index, A), I[1].indices)..., to_indices(A, indstail, tail(I))...)
    end

#@ base/multidimensional.jl:504-504
    @inline in(i::CartesianIndex, r::CartesianIndices) = false

#@ base/multidimensional.jl:505-505
    @inline in(i::CartesianIndex{N}, r::CartesianIndices{N}) where {N} = all(map(in, i.I, r.indices))

#@ base/multidimensional.jl:507-507
    copy(iter::CartesianIndices) = iter

#@ base/multidimensional.jl:510-512
    function simd_outer_range(iter::CartesianIndices)
        CartesianIndices(tail(iter.indices))
    end

#@ base/multidimensional.jl:515-515
    simd_inner_length(iter::CartesianIndices, I::CartesianIndex) = Base.length(iter.indices[1])

#@ base/multidimensional.jl:518-519
    @propagate_inbounds simd_index(iter::CartesianIndices, Ilast::CartesianIndex, I1::Int) =
        CartesianIndex(iter.indices[1][I1+firstindex(iter.indices[1])], Ilast)

#@ base/multidimensional.jl:526-526
    @inline _split1(t, ref) = (t[1], _split1(tail(t), tail(ref))...)

#@ base/multidimensional.jl:527-527
    @inline _splitrest(t, ref) = _splitrest(tail(t), tail(ref))

#@ base/multidimensional.jl:529-529
    _split1(::Tuple{}, ::Tuple{}) = ()

#@ base/multidimensional.jl:530-530
    _split1(::Tuple{}, ref) = ()

#@ base/multidimensional.jl:531-531
    _split1(t, ::Tuple{}) = ()

#@ base/multidimensional.jl:532-532
    _splitrest(::Tuple{}, ::Tuple{}) = ()

#@ base/multidimensional.jl:533-533
    _splitrest(t, ::Tuple{}) = t

#@ base/multidimensional.jl:534-534
    _splitrest(::Tuple{}, ref) = ()

#@ base/multidimensional.jl:546-548
    @inline function Base._reverse(iter::CartesianIndices, ::Colon)
        CartesianIndices(reverse.(iter.indices))
    end

#@ base/multidimensional.jl:550-555
    Base.@constprop :aggressive function Base._reverse(iter::CartesianIndices, dim::Integer)
        1 <= dim <= ndims(iter) || throw(ArgumentError(Base.LazyString("invalid dimension ", dim, " in reverse")))
        ndims(iter) == 1 && return Base._reverse(iter, :)
        indices = iter.indices
        return CartesianIndices(Base.setindex(indices, reverse(indices[dim]), dim))
    end

#@ base/multidimensional.jl:557-565
    Base.@constprop :aggressive function Base._reverse(iter::CartesianIndices, dims::Tuple{Vararg{Integer}})
        indices = iter.indices
        # use `sum` to force const fold
        dimrev = ntuple(i -> sum(==(i), dims; init = 0) == 1, Val(length(indices)))
        length(dims) == sum(dimrev) || throw(ArgumentError(Base.LazyString("invalid dimensions ", dims, " in reverse")))
        length(dims) == length(indices) && return Base._reverse(iter, :)
        indices′ = map((i, f) -> f ? (@noinline reverse(i)) : i, indices, dimrev)
        return CartesianIndices(indices′)
    end

#@ base/multidimensional.jl:591-591
    @inline __dec(::Tuple{}, ::Tuple{}) = false, ()

#@ base/multidimensional.jl:592-597
    @inline function __dec(state::Tuple{Int}, indices::Tuple{OrdinalRangeInt})
        rng = indices[1]
        I = state[1] -% step(rng)
        valid = state[1] != first(rng)
        return valid, (I,)
    end

#@ base/multidimensional.jl:598-606
    @inline function __dec(state::Tuple{Int,Int,Vararg{Int}}, indices::Tuple{OrdinalRangeInt,OrdinalRangeInt,Vararg{OrdinalRangeInt}})
        rng = indices[1]
        I = state[1] -% step(rng)
        if state[1] != first(rng)
            return true, (I, tail(state)...)
        end
        valid, I = __dec(tail(state), tail(indices))
        return valid, (last(rng), I...)
    end

#@ base/multidimensional.jl:611-613
    function Base.LinearIndices(inds::CartesianIndices{N,R}) where {N,R<:NTuple{N, AbstractUnitRange}}
        LinearIndices{N,R}(inds.indices)
    end

#@ base/multidimensional.jl:614-624
    function Base.LinearIndices(inds::CartesianIndices)
        indices = inds.indices
        if all(x->step(x)==1, indices)
            indices = map(rng->first(rng):last(rng), indices)
            LinearIndices{length(indices), typeof(indices)}(indices)
        else
            # Given the fact that StepRange 1:2:4 === 1:2:3, we lost the original size information
            # and thus cannot calculate the correct linear indices when the steps are not 1.
            throw(ArgumentError(LazyString("LinearIndices for ", typeof(inds), " with non-1 step size is not yet supported.")))
        end
    end

#@ base/multidimensional.jl:630-632
    function Base.collect(inds::CartesianIndices{N, R}) where {N,R<:NTuple{N, AbstractUnitRange}}
        Base._collect_indices(axes(inds), inds)
    end

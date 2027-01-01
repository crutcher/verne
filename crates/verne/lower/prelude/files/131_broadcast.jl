# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/broadcast.jl:640-643
@inline function Base.checkbounds(bc::Broadcasted, I::Integer)
    Base.checkindex(Bool, eachindex(IndexLinear(), bc), I) || Base.throw_boundserror(bc, I)
    nothing
end

#@ base/broadcast.jl:651-651
Base.@propagate_inbounds _broadcast_getindex(A::Union{Ref,AbstractArray{<:Any,0},Number}, I) = A[] # Scalar-likes can just ignore all indices

#@ base/broadcast.jl:652-652
Base.@propagate_inbounds _broadcast_getindex(::Ref{Type{T}}, I) where {T} = T

#@ base/broadcast.jl:654-654
Base.@propagate_inbounds _broadcast_getindex(A::Tuple{Any}, I) = A[1]

#@ base/broadcast.jl:655-655
Base.@propagate_inbounds _broadcast_getindex(A::Tuple, I) = A[I[1]]

#@ base/broadcast.jl:657-657
Base.@propagate_inbounds _broadcast_getindex(A, I) = A[newindex(A, I)]

#@ base/broadcast.jl:664-668
struct Extruded{T, K, D}
    x::T
    keeps::K    # A tuple of booleans, specifying which indices should be passed normally
    defaults::D # A tuple of integers, specifying the index to use when keeps[i] is false (as defaults[i])
end

#@ base/broadcast.jl:669-669
@inline axes(b::Extruded) = axes(b.x)

#@ base/broadcast.jl:670-670
Base.@propagate_inbounds _broadcast_getindex(b::Extruded, i) = b.x[newindex(i, b.keeps, b.defaults)]

#@ base/broadcast.jl:671-671
extrude(x::AbstractArray) = Extruded(x, newindexer(x)...)

#@ base/broadcast.jl:672-672
extrude(x) = x

#@ base/broadcast.jl:675-678
Base.@propagate_inbounds function _broadcast_getindex(bc::Broadcasted{<:Any,<:Any,<:Any,<:Any}, I)
    args = _getindex(bc.args, I)
    return _broadcast_getindex_evalf(bc.f, args...)
end

#@ base/broadcast.jl:685-688
Base.@propagate_inbounds function _broadcast_getindex(bc::Broadcasted{<:Any,<:Any,<:Any,<:Tuple{Ref{Type{T}},Vararg{Any}}}, I) where {T}
    args = _getindex(tail(bc.args), I)
    return _broadcast_getindex_evalf(bc.f, T, args...)
end

#@ base/broadcast.jl:689-693
Base.@propagate_inbounds function _broadcast_getindex(bc::Broadcasted{<:Any,<:Any,<:Any,<:Tuple{Any,Ref{Type{T}},Vararg{Any}}}, I) where {T}
    arg1 = _broadcast_getindex(bc.args[1], I)
    args = _getindex(tail(tail(bc.args)), I)
    return _broadcast_getindex_evalf(bc.f, arg1, T, args...)
end

#@ base/broadcast.jl:694-697
Base.@propagate_inbounds function _broadcast_getindex(bc::Broadcasted{<:Any,<:Any,<:Any,<:Tuple{Ref{Type{T}},Ref{Type{S}},Vararg{Any}}}, I) where {T,S}
    args = _getindex(tail(tail(bc.args)), I)
    return _broadcast_getindex_evalf(bc.f, T, S, args...)
end

#@ base/broadcast.jl:704-704
@inline _broadcast_getindex_evalf(f::Tf, args::Vararg{Any,N}) where {Tf,N} = f(args...)  # not propagate_inbounds

#@ base/broadcast.jl:737-737
broadcastable(::Type{T}) where {T} = Ref{Type{T}}(T)

#@ base/broadcast.jl:740-740
broadcastable(x) = collect(x)

#@ base/broadcast.jl:744-744
_bc_eltype(bc::Broadcasted, i) = bc.f(_bc_eltypes(bc.args, i)...)

#@ base/broadcast.jl:747-747
_bc_eltype(x::Number, i) = _broadcast_getindex(x, i)

#@ base/broadcast.jl:748-748
_bc_eltype(x::Tuple, i) = _broadcast_getindex(x, i)

#@ base/broadcast.jl:751-751
_bc_eltype(x, i) = _broadcast_getindex(Base.inferencebarrier(x), i)::eltype(x)

#@ base/broadcast.jl:753-753
_bc_eltypes(args::Tuple, i) = (_bc_eltype(args[1], i), _bc_eltypes(tail(args), i)...)

#@ base/broadcast.jl:754-754
_bc_eltypes(::Tuple{}, i) = ()

#@ base/broadcast.jl:756-761
function result_eltype(bc::Broadcasted)
    argtypes = Iterators.TupleOrBottom(typeof(bc), eltype(eachindex(bc)))
    argtypes === Union{} && return Union{}
    rettype = Base._return_type(_bc_eltype, argtypes)
    return promote_typejoin_union(rettype)
end

#@ base/broadcast.jl:765-765
_broadcast_getindex_eltype(bc::Broadcasted) = combine_eltypes(bc.f, bc.args)

#@ base/broadcast.jl:766-766
_broadcast_getindex_eltype(A) = eltype(A)  # Tuple, Array, etc.

#@ base/broadcast.jl:768-768
eltypes(::Tuple{}) = Tuple{}

#@ base/broadcast.jl:769-769
eltypes(t::Tuple{Any}) = Iterators.TupleOrBottom(_broadcast_getindex_eltype(t[1]))

#@ base/broadcast.jl:770-770
eltypes(t::Tuple{Any,Any}) = Iterators.TupleOrBottom(_broadcast_getindex_eltype(t[1]), _broadcast_getindex_eltype(t[2]))

#@ base/broadcast.jl:771-771
eltypes(t::Tuple) = (TT = eltypes(tail(t)); TT === Union{} ? Union{} : Iterators.TupleOrBottom(_broadcast_getindex_eltype(t[1]), TT.parameters...))

#@ base/broadcast.jl:774-778
function combine_eltypes(f, args::Tuple)
    argT = eltypes(args)
    argT === Union{} && return Union{}
    return promote_typejoin_union(Base._return_type(f, argT))
end

#@ base/broadcast.jl:859-859
broadcast(f::Tf, As::Vararg{Any,N}) where {Tf,N} = materialize(broadcasted(f, As...))

#@ base/broadcast.jl:862-862
@inline broadcast(f, x::Number...) = f(x...)

#@ base/broadcast.jl:863-863
@inline broadcast(f, t::NTuple{N,Any}, ts::Vararg{NTuple{N,Any}}) where {N} = map(f, t, ts...)

#@ base/broadcast.jl:898-898
broadcast!(f::Tf, dest, As::Vararg{Any,N}) where {Tf,N} = (materialize!(dest, broadcasted(f, As...)); dest)

#@ base/broadcast.jl:908-912
@inline function broadcast_preserving_zero_d(f, As...)
    bc = broadcasted(f, As...)
    r = materialize(bc)
    return length(axes(bc)) == 0 ? fill!(similar(bc, typeof(r)), r) : r
end

#@ base/broadcast.jl:913-913
@inline broadcast_preserving_zero_d(f) = fill(f())

#@ base/broadcast.jl:914-914
@inline broadcast_preserving_zero_d(f, as::Number...) = fill(f(as...))

#@ base/broadcast.jl:921-921
@inline materialize(bc::Broadcasted) = copy(instantiate(bc))

#@ base/broadcast.jl:922-922
materialize(x) = x

#@ base/broadcast.jl:924-926
@inline function materialize!(dest, x)
    return materialize!(dest, instantiate(Broadcasted(identity, (x,), axes(dest))))
end

#@ base/broadcast.jl:928-930
@inline function materialize!(dest, bc::Broadcasted{<:Any})
    return materialize!(combine_styles(dest, bc), dest, bc)
end

#@ base/broadcast.jl:932-934
@inline function materialize!(::BroadcastStyle, dest, bc::Broadcasted{<:Any})
    return copyto!(dest, instantiate(Broadcasted(bc.style, bc.f, bc.args, axes(dest))))
end

#@ base/broadcast.jl:937-939
@noinline function _throw_unwritable_dest(@nospecialize dest)
    throw(ArgumentError(LazyString("cannot broadcast-assign (`.=`) into a value of type ", typeof(dest))))
end

#@ base/broadcast.jl:942-942
@inline copy(bc::Broadcasted{<:AbstractArrayStyle{0}}) = bc[CartesianIndex()]

#@ base/broadcast.jl:943-944
copy(bc::Broadcasted{<:Union{Nothing,Unknown}}) =
    throw(ArgumentError("broadcasting requires an assigned BroadcastStyle"))

#@ base/broadcast.jl:948-975
@inline function copy(bc::Broadcasted)
    ElType = result_eltype(bc)
    if Base.isconcretetype(ElType)
        # We can trust it and defer to the simpler `copyto!`
        return copyto!(similar(bc, ElType), bc)
    end
    # When ElType is not concrete, use narrowing. Use the first output
    # value to determine the starting output eltype; copyto_nonleaf!
    # will widen `dest` as needed to accommodate later values.
    bc′ = preprocess(nothing, bc)
    iter = eachindex(bc′)
    y = iterate(iter)
    if y === nothing
        # if empty, take the ElType at face value
        return similar(bc′, ElType)
    end
    # Initialize using the first value
    I, state = y
    @inbounds val = bc′[I]
    dest = similar(bc′, typeof(val))
    @inbounds dest[I] = val
    # Now handle the remaining values
    # The typeassert gives inference a helping hand on the element type and dimensionality
    # (work-around for #28382)
    ElType′ = ElType === Union{} ? Any : ElType <: Type ? Type : ElType
    RT = dest isa AbstractArray ? AbstractArray{<:ElType′, ndims(dest)} : Any
    return copyto_nonleaf!(dest, bc′, iter, state, 1)::RT
end

#@ base/broadcast.jl:980-980
@inline copyto!(dest::AbstractArray, bc::Broadcasted) = copyto!(dest, convert(Broadcasted{Nothing}, bc))

#@ base/broadcast.jl:983-993
@inline function copyto!(dest::AbstractArray, bc::Broadcasted{<:AbstractArrayStyle{0}})
    # Typically, we must independently execute bc for every storage location in `dest`, but:
    # IF we're in the common no-op identity case with no nested args (like `dest .= val`),
    if bc.f === identity && bc.args isa Tuple{Any} && isflat(bc)
        # THEN we can just extract the argument and `fill!` the destination with it
        return fill!(dest, bc.args[1][])
    else
        # Otherwise, fall back to the default implementation like above
        return copyto!(dest, convert(Broadcasted{Nothing}, bc))
    end
end

#@ base/broadcast.jl:1001-1001
broadcast_unalias(dest, src) = dest === src ? src : unalias(dest, src)

#@ base/broadcast.jl:1002-1002
broadcast_unalias(::Nothing, src) = src

#@ base/broadcast.jl:1007-1007
@inline preprocess(dest, bc::Broadcasted) = Broadcasted(bc.style, bc.f, preprocess_args(dest, bc.args), bc.axes)

#@ base/broadcast.jl:1008-1008
preprocess(dest, x) = extrude(broadcast_unalias(dest, x))

#@ base/broadcast.jl:1010-1010
@inline preprocess_args(dest, args::Tuple) = (preprocess(dest, args[1]), preprocess_args(dest, tail(args))...)

#@ base/broadcast.jl:1011-1011
@inline preprocess_args(dest, args::Tuple{Any}) = (preprocess(dest, args[1]),)

#@ base/broadcast.jl:1012-1012
@inline preprocess_args(dest, args::Tuple{}) = ()

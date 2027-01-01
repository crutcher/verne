# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/broadcast.jl:670-670
Base.@propagate_inbounds _broadcast_getindex(b::Extruded, i) = b.x[newindex(i, b.keeps, b.defaults)]

#@ base/broadcast.jl:671-671
extrude(x::AbstractArray) = Extruded(x, newindexer(x)...)

#@ base/broadcast.jl:672-672
extrude(x) = x

#@ base/broadcast.jl:704-704
@inline _broadcast_getindex_evalf(f::Tf, args::Vararg{Any,N}) where {Tf,N} = f(args...)  # not propagate_inbounds

#@ base/broadcast.jl:737-737
broadcastable(::Type{T}) where {T} = Ref{Type{T}}(T)

#@ base/broadcast.jl:740-740
broadcastable(x) = collect(x)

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

#@ base/broadcast.jl:922-922
materialize(x) = x

#@ base/broadcast.jl:924-926
@inline function materialize!(dest, x)
    return materialize!(dest, instantiate(Broadcasted(identity, (x,), axes(dest))))
end

#@ base/broadcast.jl:937-939
@noinline function _throw_unwritable_dest(@nospecialize dest)
    throw(ArgumentError(LazyString("cannot broadcast-assign (`.=`) into a value of type ", typeof(dest))))
end

#@ base/broadcast.jl:1001-1001
broadcast_unalias(dest, src) = dest === src ? src : unalias(dest, src)

#@ base/broadcast.jl:1002-1002
broadcast_unalias(::Nothing, src) = src

#@ base/broadcast.jl:1008-1008
preprocess(dest, x) = extrude(broadcast_unalias(dest, x))

#@ base/broadcast.jl:1010-1010
@inline preprocess_args(dest, args::Tuple) = (preprocess(dest, args[1]), preprocess_args(dest, tail(args))...)

#@ base/broadcast.jl:1011-1011
@inline preprocess_args(dest, args::Tuple{Any}) = (preprocess(dest, args[1]),)

#@ base/broadcast.jl:1012-1012
@inline preprocess_args(dest, args::Tuple{}) = ()

#@ base/broadcast.jl:1083-1083
_chunkop(f, args) = nothing

#@ base/broadcast.jl:1084-1084
_chunkop(::Union{typeof(&), typeof(*), typeof(min)}, args) = &

#@ base/broadcast.jl:1085-1085
_chunkop(::Union{typeof(|), typeof(max)}, args) = |

#@ base/broadcast.jl:1086-1086
_chunkop(::typeof(xor), args) = xor

#@ base/broadcast.jl:1087-1087
_chunkop(::typeof(nand), args) = nand

#@ base/broadcast.jl:1088-1088
_chunkop(::typeof(nor), args) = nor

#@ base/broadcast.jl:1089-1089
_chunkop(::Union{typeof(~), typeof(!)}, args) = ~

#@ base/broadcast.jl:1090-1090
_chunkop(::typeof(identity), args) = identity

#@ base/broadcast.jl:1091-1091
_chunkop(::typeof(==), ::Tuple{Any,Any}) = (x, y) -> ~xor(x, y)

#@ base/broadcast.jl:1092-1092
_chunkop(::typeof(!=), ::Tuple{Any,Any}) = xor

#@ base/broadcast.jl:1093-1093
_chunkop(::typeof(<), ::Tuple{Any,Any}) = (x, y) -> ~x & y

#@ base/broadcast.jl:1094-1094
_chunkop(::typeof(<=), ::Tuple{Any,Any}) = (x, y) -> ~x | y

#@ base/broadcast.jl:1095-1095
_chunkop(::typeof(>), ::Tuple{Any,Any}) = (x, y) -> x & ~y

#@ base/broadcast.jl:1096-1096
_chunkop(::typeof(>=), ::Tuple{Any,Any}) = (x, y) -> x | ~y

#@ base/broadcast.jl:1101-1101
ischunkedbroadcast(R, args) = false

#@ base/broadcast.jl:1102-1102
ischunkedbroadcast(R, args::Tuple{<:BitArray,Vararg{Any}}) = size(R) == size(args[1]) && ischunkedbroadcast(R, tail(args))

#@ base/broadcast.jl:1103-1103
ischunkedbroadcast(R, args::Tuple{<:Bool,Vararg{Any}}) = ischunkedbroadcast(R, tail(args))

#@ base/broadcast.jl:1105-1105
ischunkedbroadcast(R, args::Tuple{}) = true

#@ base/broadcast.jl:1111-1111
liftfuncs(x) = x

#@ base/broadcast.jl:1113-1113
liftchunks(::Tuple{}) = ()

#@ base/broadcast.jl:1114-1114
liftchunks(args::Tuple{<:BitArray,Vararg{Any}}) = (args[1].chunks, liftchunks(tail(args))...)

#@ base/broadcast.jl:1116-1116
liftchunks(args::Tuple{<:Bool,Vararg{Any}}) = (ifelse(args[1], typemax(UInt64), UInt64(0)), liftchunks(tail(args))...)

#@ base/broadcast.jl:1117-1117
ithchunk(i) = ()

#@ base/broadcast.jl:1118-1118
Base.@propagate_inbounds ithchunk(i, c::Vector{UInt64}, args...) = (c[i], ithchunk(i, args...)...)

#@ base/broadcast.jl:1119-1119
Base.@propagate_inbounds ithchunk(i, b::UInt64, args...) = (b, ithchunk(i, args...)...)

#@ base/broadcast.jl:1133-1134
@noinline throwdm(axdest, axsrc) =
    throw(DimensionMismatch(LazyString("destination axes ", axdest, " are not compatible with source axes ", axsrc)))

#@ base/broadcast.jl:1136-1143
function restart_copyto_nonleaf!(newdest, dest, bc, val, I, iter, state, count)
    # Function barrier that makes the copying to newdest type stable
    for II in Iterators.take(iter, count)
        newdest[II] = dest[II]
    end
    newdest[I] = val
    return copyto_nonleaf!(newdest, bc, iter, state, count+1)
end

#@ base/broadcast.jl:1245-1245
Base.lerpi(j::Integer, d::Integer, a::T, b::T) where {T} = T(Base._lerp.(j/d, a, b))

#@ base/broadcast.jl:1248-1249
broadcasted(::typeof(+), I::CartesianIndices{N}, j::CartesianIndex{N}) where N =
    CartesianIndices(map((rng, offset)->rng .+ offset, I.indices, Tuple(j)))

#@ base/broadcast.jl:1250-1251
broadcasted(::typeof(+), j::CartesianIndex{N}, I::CartesianIndices{N}) where N =
    I .+ j

#@ base/broadcast.jl:1252-1253
broadcasted(::typeof(-), I::CartesianIndices{N}, j::CartesianIndex{N}) where N =
    CartesianIndices(map((rng, offset)->rng .- offset, I.indices, Tuple(j)))

#@ base/broadcast.jl:1261-1265
struct BitMaskedBitArray{N,M}
    parent::BitArray{N}
    mask::BitArray{M}
    BitMaskedBitArray{N,M}(parent, mask) where {N,M} = new(parent, mask)
end

#@ base/broadcast.jl:1266-1269
@inline function BitMaskedBitArray(parent::BitArray{N}, mask::BitArray{M}) where {N,M}
    @boundscheck checkbounds(parent, mask)
    BitMaskedBitArray{N,M}(parent, mask)
end

#@ base/broadcast.jl:1270-1270
Base.@propagate_inbounds dotview(B::BitArray, i::BitArray) = BitMaskedBitArray(B, i)

#@ base/broadcast.jl:1275-1288
function Base.fill!(B::BitMaskedBitArray, b::Bool)
    Bc = B.parent.chunks
    Ic = B.mask.chunks
    @inbounds if b
        for i = 1:length(Bc)
            Bc[i] |= Ic[i]
        end
    else
        for i = 1:length(Bc)
            Bc[i] &= ~Ic[i]
        end
    end
    return B
end

#@ base/broadcast.jl:1300-1300
Base.@propagate_inbounds dotview(args...) = Base.maybeview(args...)

#@ base/broadcast.jl:1307-1307
dottable(x) = false # avoid dotting spliced objects (e.g. view calls inserted by @view)

#@ base/broadcast.jl:1309-1309
dottable(x::Symbol) = (!isoperator(x) || first(string(x)) != '.' || x === :..) && x !== :(:)

#@ base/broadcast.jl:1310-1310
dottable(x::Expr) = x.head !== :$

#@ base/broadcast.jl:1311-1311
undot(x) = x

#@ base/broadcast.jl:1312-1320
function undot(x::Expr)
    if x.head === :.=
        Expr(:(=), x.args...)
    elseif x.head === :block # occurs in for x=..., y=...
        Expr(:block, Base.mapany(undot, x.args)...)
    else
        x
    end
end

#@ base/broadcast.jl:1321-1321
__dot__(x) = x

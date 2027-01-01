# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/broadcast.jl:1015-1031
@inline function copyto!(dest::AbstractArray, bc::Broadcasted{Nothing})
    axes(dest) == axes(bc) || throwdm(axes(dest), axes(bc))
    # Performance optimization: broadcast!(identity, dest, A) is equivalent to copyto!(dest, A) if indices match
    if bc.f === identity && bc.args isa Tuple{AbstractArray} # only a single input argument to broadcast!
        A = bc.args[1]
        if axes(dest) == axes(A)
            return copyto!(dest, A)
        end
    end
    bc′ = preprocess(dest, bc)
    # Performance may vary depending on whether `@inbounds` is placed outside the
    # for loop or not. (cf. https://github.com/JuliaLang/julia/issues/38086)
    @inbounds @simd for I in eachindex(bc′)
        dest[I] = bc′[I]
    end
    return dest
end

#@ base/broadcast.jl:1035-1073
@inline function copyto!(dest::BitArray, bc::Broadcasted{Nothing})
    axes(dest) == axes(bc) || throwdm(axes(dest), axes(bc))
    ischunkedbroadcast(dest, bc) && return chunkedcopyto!(dest, bc)
    ndims(dest) == 0 && (dest[] = bc[]; return dest)
    bc′ = preprocess(dest, bc)
    # The broadcast axes can have an unsigned eltype, so use the destination's Int axes
    # to keep the index arithmetic below from wrapping.
    ax = axes(dest)
    ax1, out = ax[1], CartesianIndices(tail(ax))
    destc, indc = dest.chunks, 0
    bitst, remain = 0, UInt64(0)
    for I in out
        i = first(ax1) - 1
        if ndims(bc) == 1 || bitst >= 64 - length(ax1)
            if ndims(bc) > 1 && bitst != 0
                @inbounds @simd for j = bitst:63
                    remain |= UInt64(convert(Bool, bc′[i+=1, I])) << (j & 63)
                end
                @inbounds destc[indc+=1] = remain
                bitst, remain = 0, UInt64(0)
            end
            while i <= last(ax1) - 64
                z = UInt64(0)
                @inbounds @simd for j = 0:63
                    z |= UInt64(convert(Bool, bc′[i+=1, I])) << (j & 63)
                end
                @inbounds destc[indc+=1] = z
            end
        end
        @inbounds @simd for j = i+1:last(ax1)
            remain |= UInt64(convert(Bool, bc′[j, I])) << (bitst & 63)
            bitst += 1
        end
    end
    @inbounds if bitst != 0
        destc[indc+1] = remain
    end
    return dest
end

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

#@ base/broadcast.jl:1098-1098
ischunkedbroadcast(R, bc::Broadcasted) = ischunkedbroadcast(R, bc, _chunkop(bc.f, bc.args))

#@ base/broadcast.jl:1099-1099
ischunkedbroadcast(R, bc::Broadcasted, ::Nothing) = false

#@ base/broadcast.jl:1100-1100
ischunkedbroadcast(R, bc::Broadcasted, f) = ischunkedbroadcast(R, bc.args)

#@ base/broadcast.jl:1101-1101
ischunkedbroadcast(R, args) = false

#@ base/broadcast.jl:1102-1102
ischunkedbroadcast(R, args::Tuple{<:BitArray,Vararg{Any}}) = size(R) == size(args[1]) && ischunkedbroadcast(R, tail(args))

#@ base/broadcast.jl:1103-1103
ischunkedbroadcast(R, args::Tuple{<:Bool,Vararg{Any}}) = ischunkedbroadcast(R, tail(args))

#@ base/broadcast.jl:1104-1104
ischunkedbroadcast(R, args::Tuple{<:Broadcasted,Vararg{Any}}) = ischunkedbroadcast(R, args[1]) && ischunkedbroadcast(R, tail(args))

#@ base/broadcast.jl:1105-1105
ischunkedbroadcast(R, args::Tuple{}) = true

#@ base/broadcast.jl:1108-1108
liftfuncs(bc::Broadcasted{<:Any,<:Any,<:Any}) = liftfuncs(bc, _chunkop(bc.f, bc.args))

#@ base/broadcast.jl:1109-1109
liftfuncs(bc::Broadcasted, ::Nothing) = Broadcasted(bc.style, bc.f, map(liftfuncs, bc.args), bc.axes)

#@ base/broadcast.jl:1110-1110
liftfuncs(bc::Broadcasted, f) = Broadcasted(bc.style, f, map(liftfuncs, bc.args), bc.axes)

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

#@ base/broadcast.jl:1120-1130
@inline function chunkedcopyto!(dest::BitArray, bc::Broadcasted)
    isempty(dest) && return dest
    f = flatten(liftfuncs(bc))
    args = liftchunks(f.args)
    dc = dest.chunks
    @simd for i in eachindex(dc)
        @inbounds dc[i] = f.f(ithchunk(i, args...)...)
    end
    @inbounds dc[end] &= Base._msk_end(dest)
    return dest
end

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

#@ base/broadcast.jl:1145-1163
function copyto_nonleaf!(dest, bc::Broadcasted, iter, state, count)
    T = eltype(dest)
    while true
        y = iterate(iter, state)
        y === nothing && break
        I, state = y
        @inbounds val = bc[I]
        if val isa T
            @inbounds dest[I] = val
        else
            # This element type doesn't fit in dest. Allocate a new dest with wider eltype,
            # copy over old values, and continue
            newdest = Base.similar(bc, promote_typejoin(T, typeof(val)))
            return restart_copyto_nonleaf!(newdest, dest, bc, val, I, iter, state, count)
        end
        count += 1
    end
    return dest
end

#@ base/broadcast.jl:1167-1172
@inline function copy(bc::Broadcasted{Style{Tuple}})
    dim = axes(bc)
    length(dim) == 1 || throw(DimensionMismatch("tuple only supports one dimension"))
    N = length(dim[1])
    return ntuple(k -> @inbounds(_broadcast_getindex(bc, k)), Val(N))
end

#@ base/broadcast.jl:1176-1176
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), r::AbstractRange) = r

#@ base/broadcast.jl:1178-1178
broadcasted(::DefaultArrayStyle{1}, ::typeof(-), r::AbstractRange) = range(-first(r), step=negate(step(r)), length=length(r))

#@ base/broadcast.jl:1179-1179
broadcasted(::DefaultArrayStyle{1}, ::typeof(-), r::OrdinalRange) = range(-first(r), -last(r), step=negate(step(r)))

#@ base/broadcast.jl:1180-1180
broadcasted(::DefaultArrayStyle{1}, ::typeof(-), r::StepRangeLen) = StepRangeLen(-r.ref, negate(r.step), length(r), r.offset)

#@ base/broadcast.jl:1181-1181
broadcasted(::DefaultArrayStyle{1}, ::typeof(-), r::LinRange) = LinRange(-r.start, -r.stop, length(r))

#@ base/broadcast.jl:1184-1184
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), r::AbstractRange, x::Number) = range(first(r) + x, step=step(r), length=length(r))

#@ base/broadcast.jl:1185-1185
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), x::Number, r::AbstractRange) = range(x + first(r), step=step(r), length=length(r))

#@ base/broadcast.jl:1186-1186
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), r::OrdinalRange, x::Integer) = range(first(r) + x, last(r) + x, step=step(r))

#@ base/broadcast.jl:1187-1187
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), x::Integer, r::OrdinalRange) = range(x + first(r), x + last(r), step=step(r))

#@ base/broadcast.jl:1188-1188
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), r::AbstractUnitRange, x::Integer) = range(first(r) + x, last(r) + x)

#@ base/broadcast.jl:1189-1189
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), x::Integer, r::AbstractUnitRange) = range(x + first(r), x + last(r))

#@ base/broadcast.jl:1190-1190
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), r::AbstractUnitRange, x::Real) = range(first(r) + x, length=length(r))

#@ base/broadcast.jl:1191-1191
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), x::Real, r::AbstractUnitRange) = range(x + first(r), length=length(r))

#@ base/broadcast.jl:1192-1193
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), r::StepRangeLen{T}, x::Number) where T =
    StepRangeLen{typeof(T(r.ref)+x)}(r.ref + x, r.step, length(r), r.offset)

#@ base/broadcast.jl:1194-1195
broadcasted(::DefaultArrayStyle{1}, ::typeof(+), x::Number, r::StepRangeLen{T}) where T =
    StepRangeLen{typeof(x+T(r.ref))}(x + r.ref, r.step, length(r), r.offset)

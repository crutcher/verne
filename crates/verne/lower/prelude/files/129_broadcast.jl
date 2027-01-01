# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/broadcast.jl:16-16
const broadcast_axes = axes

#@ base/broadcast.jl:34-34
abstract type BroadcastStyle end

#@ base/broadcast.jl:36-36
struct Unknown <: BroadcastStyle end

#@ base/broadcast.jl:37-37
BroadcastStyle(::Type{Union{}}) = Unknown()  # ambiguity resolution

#@ base/broadcast.jl:38-38
BroadcastStyle(::Type{Union{}}, slurp...) = throw(MethodError(BroadcastStyle, (Union{}, slurp...)))

#@ base/broadcast.jl:47-47
struct Style{T} <: BroadcastStyle end

#@ base/broadcast.jl:49-49
BroadcastStyle(::Type{<:Tuple}) = Style{Tuple}()

#@ base/broadcast.jl:77-77
abstract type AbstractArrayStyle{N} <: BroadcastStyle end

#@ base/broadcast.jl:97-97
struct DefaultArrayStyle{N} <: AbstractArrayStyle{N} end

#@ base/broadcast.jl:98-98
DefaultArrayStyle(::Val{N}) where N = DefaultArrayStyle{N}()

#@ base/broadcast.jl:99-99
DefaultArrayStyle{M}(::Val{N}) where {N,M} = DefaultArrayStyle{N}()

#@ base/broadcast.jl:100-100
const DefaultVectorStyle = DefaultArrayStyle{1}

#@ base/broadcast.jl:101-101
const DefaultMatrixStyle = DefaultArrayStyle{2}

#@ base/broadcast.jl:102-102
BroadcastStyle(::Type{<:AbstractArray{T,N}}) where {T,N} = DefaultArrayStyle{N}()

#@ base/broadcast.jl:103-103
BroadcastStyle(::Type{T}) where {T} = DefaultArrayStyle{ndims(T)}()

#@ base/broadcast.jl:128-128
BroadcastStyle(::S, ::S) where S<:BroadcastStyle = S() # homogeneous types preserved

#@ base/broadcast.jl:130-130
BroadcastStyle(::BroadcastStyle, ::BroadcastStyle) = Unknown()

#@ base/broadcast.jl:132-132
BroadcastStyle(::Unknown, ::Unknown) = Unknown()

#@ base/broadcast.jl:133-133
BroadcastStyle(::S, ::Unknown) where S<:BroadcastStyle = S()

#@ base/broadcast.jl:135-135
BroadcastStyle(a::AbstractArrayStyle{0}, b::Style{Tuple}) = b

#@ base/broadcast.jl:136-136
BroadcastStyle(a::AbstractArrayStyle, ::Style{Tuple})    = a

#@ base/broadcast.jl:139-139
BroadcastStyle(::A, ::A) where A<:AbstractArrayStyle     = A()

#@ base/broadcast.jl:140-145
function BroadcastStyle(a::A, b::B) where {A<:AbstractArrayStyle{M},B<:AbstractArrayStyle{N}} where {M,N}
    if Base.typename(A) === Base.typename(B)
        return A(Val(max(M, N)))
    end
    return Unknown()
end

#@ base/broadcast.jl:147-147
BroadcastStyle(a::AbstractArrayStyle{Any}, ::DefaultArrayStyle) = a

#@ base/broadcast.jl:148-148
BroadcastStyle(a::AbstractArrayStyle{N}, ::DefaultArrayStyle{N}) where N = a

#@ base/broadcast.jl:149-150
BroadcastStyle(a::AbstractArrayStyle{M}, ::DefaultArrayStyle{N}) where {M,N} =
    typeof(a)(Val(max(M, N)))

#@ base/broadcast.jl:169-192
struct Broadcasted{Style<:Union{Nothing,BroadcastStyle}, Axes, F, Args<:Tuple} <: Base.AbstractBroadcasted
    style::Style
    f::F
    args::Args
    axes::Axes          # the axes of the resulting object (may be bigger than implied by `args` if this is nested inside a larger `Broadcasted`)

    Broadcasted(style::Union{Nothing,BroadcastStyle}, f::Tuple, args::Tuple) = error() # disambiguation: tuple is not callable
    function Broadcasted(style::Union{Nothing,BroadcastStyle}, f::F, args::Tuple, axes=nothing) where {F}
        # using Core.Typeof rather than F preserves inferrability when f is a type
        return new{typeof(style), typeof(axes), Core.Typeof(f), typeof(args)}(style, f, args, axes)
    end

    function Broadcasted(f::F, args::Tuple, axes=nothing) where {F}
        Broadcasted(combine_styles(args...)::BroadcastStyle, f, args, axes)
    end

    function Broadcasted{Style}(f::F, args, axes=nothing) where {Style, F}
        return new{Style, typeof(axes), Core.Typeof(f), typeof(args)}(Style()::Style, f, args, axes)
    end

    function Broadcasted{Style,Axes,F,Args}(f, args, axes) where {Style,Axes,F,Args}
        return new{Style, Axes, F, Args}(Style()::Style, f, args, axes)
    end
end

#@ base/broadcast.jl:194-194
struct AndAnd end

#@ base/broadcast.jl:195-195
const andand = AndAnd()

#@ base/broadcast.jl:196-196
broadcasted(::AndAnd, a, b) = broadcasted((a, b) -> a && b, a, b)

#@ base/broadcast.jl:199-204
function broadcasted(::AndAnd, a, bc::Broadcasted)
    bcf = flatten(bc)
    # Vararg type signature to specialize on args count. This is necessary for performance
    # and inexpensive because this should only ever get called with 1+N = length(bc.args)
    broadcasted(((a, args::Vararg{Any, N}) where {N}) -> a && bcf.f(args...), a, bcf.args...)
end

#@ base/broadcast.jl:205-205
struct OrOr end

#@ base/broadcast.jl:206-206
const oror = OrOr()

#@ base/broadcast.jl:207-207
broadcasted(::OrOr, a, b) = broadcasted((a, b) -> a || b, a, b)

#@ base/broadcast.jl:208-213
function broadcasted(::OrOr, a, bc::Broadcasted)
    bcf = flatten(bc)
    # Vararg type signature to specialize on args count. This is necessary for performance
    # and inexpensive because this should only ever get called with 1+N = length(bc.args)
    broadcasted(((a, args::Vararg{Any, N}) where {N}) -> a || bcf.f(args...), a, bcf.args...)
end

#@ base/broadcast.jl:215-216
Base.convert(::Type{Broadcasted{NewStyle}}, bc::Broadcasted{<:Any,Axes,F,Args}) where {NewStyle,Axes,F,Args} =
    Broadcasted{NewStyle,Axes,F,Args}(bc.f, bc.args, bc.axes)::Broadcasted{NewStyle,Axes,F,Args}

#@ base/broadcast.jl:229-229
Base.similar(bc::Broadcasted, ::Type{T}) where {T} = similar(bc, T, axes(bc))

#@ base/broadcast.jl:230-231
Base.similar(::Broadcasted{DefaultArrayStyle{N}}, ::Type{ElType}, dims) where {N,ElType} =
    similar(Array{ElType, length(dims)}, dims)

#@ base/broadcast.jl:232-233
Base.similar(::Broadcasted{DefaultArrayStyle{N}}, ::Type{Bool}, dims) where N =
    similar(BitArray, dims)

#@ base/broadcast.jl:240-240
@inline Base.axes(bc::Broadcasted) = _axes(bc, bc.axes)

#@ base/broadcast.jl:241-241
_axes(::Broadcasted, axes::Tuple) = axes

#@ base/broadcast.jl:242-242
@inline _axes(bc::Broadcasted, ::Nothing)  = combine_axes(bc.args...)

#@ base/broadcast.jl:243-243
_axes(bc::Broadcasted{<:AbstractArrayStyle{0}}, ::Nothing) = ()

#@ base/broadcast.jl:245-246
@inline Base.axes(bc::Broadcasted{<:Any, <:NTuple{N}}, d::Integer) where N =
    d <= N ? axes(bc)[d] : OneTo(1)

#@ base/broadcast.jl:248-248
BroadcastStyle(::Type{<:Broadcasted{Style}}) where {Style} = Style()

#@ base/broadcast.jl:249-250
BroadcastStyle(::Type{<:Broadcasted{S}}) where {S<:Union{Nothing,Unknown}} =
    throw(ArgumentError("Broadcasted{Unknown} wrappers do not have a style assigned"))

#@ base/broadcast.jl:252-252
argtype(::Type{BC}) where {BC<:Broadcasted} = fieldtype(BC, :args)

#@ base/broadcast.jl:253-253
argtype(bc::Broadcasted) = argtype(typeof(bc))

#@ base/broadcast.jl:255-255
@inline Base.eachindex(bc::Broadcasted) = eachindex(IndexStyle(bc), bc)

#@ base/broadcast.jl:256-256
@inline Base.eachindex(s::IndexStyle, bc::Broadcasted) = _eachindex(s, axes(bc))

#@ base/broadcast.jl:257-257
_eachindex(::IndexCartesian, t::Tuple) = CartesianIndices(t)

#@ base/broadcast.jl:258-258
_eachindex(s::IndexLinear, t::Tuple) = eachindex(s, LinearIndices(t))

#@ base/broadcast.jl:259-259
_eachindex(::IndexLinear, t::Tuple{Any}) = t[1]

#@ base/broadcast.jl:261-261
Base.IndexStyle(bc::Broadcasted) = IndexStyle(typeof(bc))

#@ base/broadcast.jl:262-262
Base.IndexStyle(::Type{<:Broadcasted{<:Any,<:Tuple{Any}}}) = IndexLinear()

#@ base/broadcast.jl:263-263
Base.IndexStyle(::Type{<:Broadcasted{<:Any}}) = IndexCartesian()

#@ base/broadcast.jl:265-265
Base.LinearIndices(bc::Broadcasted{<:Any,<:Tuple{Any}}) = LinearIndices(axes(bc))::LinearIndices{1}

#@ base/broadcast.jl:267-267
Base.ndims(bc::Broadcasted) = ndims(typeof(bc))

#@ base/broadcast.jl:268-268
Base.ndims(::Type{<:Broadcasted{<:Any,<:NTuple{N,Any}}}) where {N} = N

#@ base/broadcast.jl:269-269
Base.ndims(BC::Type{<:Broadcasted{<:Any,Nothing}}) = _maxndims(argtype(BC))

#@ base/broadcast.jl:270-272
function Base.ndims(BC::Type{<:Broadcasted{<:AbstractArrayStyle{N},Nothing}}) where {N}
    N isa Int ? N : _maxndims(argtype(BC))
end

#@ base/broadcast.jl:273-273
_maxndims(::Type{Tuple{}}) = 0

#@ base/broadcast.jl:274-274
_maxndims(::Type{Tuple{T}}) where {T} = T <: Tuple ? 1 : Int(ndims(T))::Int

#@ base/broadcast.jl:275-279
function _maxndims(Args::Type{<:Tuple{T,Vararg}}) where {T}
    m = T <: Tuple ? 1 : Int(ndims(T))::Int
    n = _maxndims(Base.tuple_type_tail(Args))
    max(m, n)
end

#@ base/broadcast.jl:281-281
Base.size(bc::Broadcasted) = map(length, axes(bc))

#@ base/broadcast.jl:282-282
Base.length(bc::Broadcasted) = prod(size(bc))

#@ base/broadcast.jl:284-287
function Base.iterate(bc::Broadcasted)
    iter = eachindex(bc)
    iterate(bc, (iter,))
end

#@ base/broadcast.jl:288-293
Base.@propagate_inbounds function Base.iterate(bc::Broadcasted, s)
    y = iterate(s...)
    y === nothing && return nothing
    i, newstate = y
    return (bc[i], (s[1], newstate))
end

#@ base/broadcast.jl:295-295
Base.IteratorSize(::Type{T}) where {T<:Broadcasted} = Base.HasShape{ndims(T)}()

#@ base/broadcast.jl:296-296
Base.IteratorEltype(::Type{<:Broadcasted}) = Base.EltypeUnknown()

#@ base/broadcast.jl:299-299
instantiate(x) = x

#@ base/broadcast.jl:310-318
@inline function instantiate(bc::Broadcasted)
    if bc.axes isa Nothing # Not done via dispatch to make it easier to extend instantiate(::Broadcasted{Style})
        axes = combine_axes(bc.args...)
    else
        axes = bc.axes
        check_broadcast_axes(axes, bc.args...)
    end
    return Broadcasted(bc.style, bc.f, bc.args, axes)
end

#@ base/broadcast.jl:319-319
instantiate(bc::Broadcasted{<:AbstractArrayStyle{0}}) = bc

#@ base/broadcast.jl:321-321
instantiate(bc::Broadcasted{Style{Tuple}, Nothing}) = bc

#@ base/broadcast.jl:322-325
function instantiate(bc::Broadcasted{Style{Tuple}})
    check_broadcast_axes(bc.axes, bc.args...)
    return bc
end

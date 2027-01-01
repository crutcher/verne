# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/tuple.jl:24-24
_counttuple(::Type) = nothing

#@ base/tuple.jl:28-28
length(@nospecialize t::Tuple) = nfields(t)

#@ base/tuple.jl:29-29
firstindex(@nospecialize t::Tuple) = 1

#@ base/tuple.jl:30-30
lastindex(@nospecialize t::Tuple) = length(t)

#@ base/tuple.jl:31-31
size(@nospecialize(t::Tuple), d::Integer) = (d == 1) ? length(t) : throw(ArgumentError("invalid tuple dimension $d"))

#@ base/tuple.jl:32-32
axes(@nospecialize t::Tuple) = (OneTo(length(t)),)

#@ base/tuple.jl:33-33
getindex(@nospecialize(t::Tuple), i::Int) = getfield(t, i, @_boundscheck)

#@ base/tuple.jl:34-34
getindex(@nospecialize(t::Tuple), i::Integer) = getfield(t, convert(Int, i), @_boundscheck)

#@ base/tuple.jl:36-36
getindex(t::Tuple, r::AbstractArray{<:Any,1}) = (eltype(t)[t[ri] for ri in r]...,)

#@ base/tuple.jl:37-37
getindex(t::Tuple, b::AbstractArray{Bool,1}) = length(b) == length(t) ? getindex(t, findall(b)) : throw(BoundsError(t, b))

#@ base/tuple.jl:38-38
getindex(t::Tuple, c::Colon) = t

#@ base/tuple.jl:40-40
get(t::Tuple, i::Integer, default) = i in 1:length(t) ? getindex(t, i) : default

#@ base/tuple.jl:41-41
get(f::Callable, t::Tuple, i::Integer) = i in 1:length(t) ? getindex(t, i) : f()

#@ base/tuple.jl:55-59
function setindex(x::Tuple, v, i::Integer)
    @boundscheck 1 <= i <= length(x) || throw(BoundsError(x, i))
    @inline
    _setindex(v, i, x...)
end

#@ base/tuple.jl:61-64 signature
function _setindex(v, i::Integer, args::Vararg{Any,N}) where {N}
    Core._unheld_body()
end

#@ base/tuple.jl:69-73
function iterate(@nospecialize(t::Tuple), i::Int=1)
    @inline
    @_nothrow_meta
    return (1 <= i <= length(t)) ? (t[i], i + 1) : nothing
end

#@ base/tuple.jl:75-75
keys(@nospecialize t::Tuple) = OneTo(length(t))

#@ base/tuple.jl:109-109
function prevind end

#@ base/tuple.jl:143-143
function nextind end

#@ base/tuple.jl:145-145
prevind(@nospecialize(t::Tuple), i::Integer) = Int(i)-1

#@ base/tuple.jl:146-146
nextind(@nospecialize(t::Tuple), i::Integer) = Int(i)+1

#@ base/tuple.jl:148-157
function keys(t::Tuple, t2::Tuple...)
    @inline
    lent = length(t)
    if !all(==(lent) ∘ length, t2)
        let inds = map(only ∘ axes, (t, t2...))
            throw_eachindex_mismatch_indices("indices", inds...)
        end
    end
    Base.OneTo(lent)
end

#@ base/tuple.jl:161-161
indexed_iterate(t::Tuple, i::Int, state=1) = (@inline; (getfield(t, i), i+1))

#@ base/tuple.jl:162-162
indexed_iterate(a::Union{Array,Memory}, i::Int, state=1) = (@inline; (a[i], i+1))

#@ base/tuple.jl:205-205
function rest end

#@ base/tuple.jl:206-206
rest(t::Tuple) = t

#@ base/tuple.jl:207-211
function rest(t::Tuple, i)
    let i = i::Int
        ntuple(x -> getfield(t, x+i-1), length(t)-i+1)
    end
end

#@ base/tuple.jl:213-213
rest(itr, state...) = Iterators.rest(itr, state...)

#@ base/tuple.jl:247-247
function split_rest end

#@ base/tuple.jl:248-253
function split_rest(itr, n::Int, state...)
    if IteratorSize(itr) == IsInfinite()
        throw(ArgumentError("Cannot split an infinite iterator in the middle."))
    end
    return _split_rest(rest(itr, state...), n)
end

#@ base/tuple.jl:254-254
_split_rest(itr, n::Int) = _split_rest(collect(itr), n)

#@ base/tuple.jl:255-260
function _check_length_split_rest(len, n)
    n < 0 && throw(ArgumentError(LazyString("n cannot be negative: ", n)))
    len < n && throw(ArgumentError(LazyString(
        "The iterator only contains ", len, " elements, but at least ", n, " were requested."
    )))
end

#@ base/tuple.jl:266-266 made 266
_split_tuple(t::Tuple, n::Int, i::Int = 1) = (t[i:n], t[n + 1:end])

#@ base/tuple.jl:268-272 made 268
function split_rest(t::Tuple, n::Int, i = 1)
    _check_length_split_rest((length(t) - Int(i)) + 1, n)
    return _split_tuple(t, length(t) - n, Int(i))
end

#@ base/tuple.jl:275-275
first(::Tuple{}) = throw(ArgumentError("tuple must be non-empty"))

#@ base/tuple.jl:276-276
first(t::Tuple) = t[1]

#@ base/tuple.jl:284-284
_eltype_ntuple(t::Type{<:Tuple{Vararg{E}}}) where {E} = @isdefined(E) ? (E isa Type ? E : Union{}) : (t <: Tuple{} ? Union{} : _compute_eltype(t))

#@ base/tuple.jl:285-285
const _eltype_ntuple_sig_condition = (Type{<:Tuple{Vararg{E}}} where E)

#@ base/tuple.jl:287-295
function eltype(t::Type{<:Tuple})
    if t <: Tuple{}
        Bottom
    elseif isa(t, _eltype_ntuple_sig_condition)
        _eltype_ntuple(t)
    else
        _compute_eltype(t)
    end
end

#@ base/tuple.jl:296-318
function _compute_eltype(@nospecialize t)
    @_total_meta
    has_free_typevars(t) && return Any
    t´ = unwrap_unionall(t)
    # Given t = Tuple{Vararg{S}} where S<:Real, the various
    # unwrapping/wrapping/va-handling here will return Real
    if t´ isa Union
        return promote_typejoin(_compute_eltype(rewrap_unionall(t´.a, t)),
                                _compute_eltype(rewrap_unionall(t´.b, t)))
    end
    p = (t´::DataType).parameters
    length(p) == 0 && return Union{}
    elt = rewrap_unionall(unwrapva(p[1]), t)
    elt isa Type || return Union{} # Tuple{2} is legal as a Type, but the eltype is Union{} since it is uninhabited
    r = elt
    for i in 2:length(p)
        r === Any && return r # if we've already reached Any, it can't widen any more
        elt = rewrap_unionall(unwrapva(p[i]), t)
        elt isa Type || return Union{} # Tuple{2} is legal as a Type, but the eltype is Union{} since it is uninhabited
        r = promote_typejoin(elt, r)
    end
    return r
end

#@ base/tuple.jl:321-321
keytype(@nospecialize t::Tuple) = keytype(typeof(t))

#@ base/tuple.jl:322-322
keytype(@nospecialize T::Type{<:Tuple}) = Int

#@ base/tuple.jl:324-324
valtype(@nospecialize t::Tuple) = valtype(typeof(t))

#@ base/tuple.jl:325-325
valtype(@nospecialize T::Type{<:Tuple}) = eltype(T)

#@ base/tuple.jl:328-328
safe_tail(t::Tuple) = tail(t)

#@ base/tuple.jl:329-329
safe_tail(t::Tuple{}) = ()

#@ base/tuple.jl:349-352
function front(t::Tuple)
    @inline
    _front(t...)
end

#@ base/tuple.jl:353-353
_front() = throw(ArgumentError("Cannot call front on an empty tuple."))

#@ base/tuple.jl:354-354
_front(v) = ()

#@ base/tuple.jl:355-358
function _front(v, t...)
    @inline
    (v, _front(t...)...)
end

#@ base/tuple.jl:363-363
map(f, t::Tuple{})              = ()

#@ base/tuple.jl:364-364
map(f, t::Tuple{Any,})          = (@inline; (f(t[1]),))

#@ base/tuple.jl:365-365
map(f, t::Tuple{Any, Any})      = (@inline; (f(t[1]), f(t[2])))

#@ base/tuple.jl:366-366
map(f, t::Tuple{Any, Any, Any}) = (@inline; (f(t[1]), f(t[2]), f(t[3])))

#@ base/tuple.jl:367-367
map(f, t::Tuple)                = (@inline; (f(t[1]), map(f,tail(t))...))

#@ base/tuple.jl:392-397
function _front_type(@nospecialize T::Type{<:Tuple})
    @_foldable_meta
    (T isa DataType && !isvatuple(T)) || return Tuple
    params = (T::DataType).parameters
    return Tuple{params[1:(length(params)::Int - 1)]...}
end

#@ base/tuple.jl:408-408
map(f, t::Tuple{},        s::Tuple{})        = ()

#@ base/tuple.jl:409-409
map(f, t::Tuple,          s::Tuple{})        = ()

#@ base/tuple.jl:410-410
map(f, t::Tuple{},        s::Tuple)          = ()

#@ base/tuple.jl:411-411
map(f, t::Tuple{Any,},    s::Tuple{Any,})    = (@inline; (f(t[1],s[1]),))

#@ base/tuple.jl:412-412
map(f, t::Tuple{Any,Any}, s::Tuple{Any,Any}) = (@inline; (f(t[1],s[1]), f(t[2],s[2])))

#@ base/tuple.jl:413-416
function map(f, t::Tuple, s::Tuple)
    @inline
    (f(t[1],s[1]), map(f, tail(t), tail(s))...)
end

#@ base/tuple.jl:426-426
heads(ts::Tuple...) = map(t -> t[1], ts)

#@ base/tuple.jl:427-427
tails(ts::Tuple...) = map(tail, ts)

#@ base/tuple.jl:428-428
map(f, ::Tuple{}, ::Tuple{}...) = ()

#@ base/tuple.jl:429-429
anyempty(x::Tuple{}, xs...) = true

#@ base/tuple.jl:430-430
anyempty(x::Tuple, xs...) = anyempty(xs...)

#@ base/tuple.jl:431-431
anyempty() = false

#@ base/tuple.jl:432-436
function map(f, t1::Tuple, t2::Tuple, ts::Tuple...)
    @inline
    anyempty(t1, t2, ts...) && return ()
    (f(heads(t1, t2, ts...)...), map(f, tails(t1, t2, ts...)...)...)
end

#@ base/tuple.jl:448-448
fill_to_length(t::Tuple{}, val, ::Val{1}) = (val,)

#@ base/tuple.jl:449-449
fill_to_length(t::Tuple{Any}, val, ::Val{2}) = (t..., val)

#@ base/tuple.jl:450-450
fill_to_length(t::Tuple{}, val, ::Val{2}) = (val, val)

#@ base/tuple.jl:458-473
function tuple_type_tail(T::Type)
    @_foldable_meta # TODO: this method is wrong (and not :foldable)
    if isa(T, UnionAll)
        return UnionAll(T.var, tuple_type_tail(T.body))
    elseif isa(T, Union)
        return Union{tuple_type_tail(T.a), tuple_type_tail(T.b)}
    else
        T.name === Tuple.name || throw(MethodError(tuple_type_tail, (T,)))
        if isvatuple(T) && length(T.parameters) == 1
            va = unwrap_unionall(T.parameters[1])::Core.TypeofVararg
            (isdefined(va, :N) && isa(va.N, Int)) || return T
            return Tuple{Vararg{va.T, va.N-1}}
        end
        return Tuple{argtail(T.parameters...)...}
    end
end

#@ base/tuple.jl:482-482
_totuple(::Type{Tuple{}}, itr, s...) = ()

#@ base/tuple.jl:484-487
function _totuple_err(@nospecialize T)
    @noinline
    throw(ArgumentError(LazyString("too few elements for tuple type ", T)))
end

#@ base/tuple.jl:489-500
function _totuple(::Type{T}, itr, s::Vararg{Any,N}) where {T,N}
    @inline
    y = iterate(itr, s...)
    y === nothing && _totuple_err(T)
    T1 = fieldtype(T, 1)
    y1 = y[1]
    t1 = y1 isa T1 ? y1 : convert(T1, y1)::T1
    # inference may give up in recursive calls, so annotate here to force accurate return type to be propagated
    rT = tuple_type_tail(T)
    ts = _totuple(rT, itr, y[2])::rT
    return (t1, ts...)::T
end

#@ base/tuple.jl:514-514
_totuple(::Type{Tuple{Vararg{E}}}, itr, s...) where {E} = (collect(E, Iterators.rest(itr,s...))...,)

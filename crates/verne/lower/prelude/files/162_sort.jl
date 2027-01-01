# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/sort.jl:44-44
abstract type Algorithm end

#@ base/sort.jl:48-60
function issorted(itr, order::Ordering)
    y = iterate(itr)
    y === nothing && return true
    prev, state = y
    y = iterate(itr, state)
    while y !== nothing
        this, state = y
        lt(order, this, prev) && return false
        prev = this
        y = iterate(itr, state)
    end
    return true
end

#@ base/sort.jl:86-95
function issorted(itr;
        lt=isless, by=identity, rev::Union{Bool,Nothing}=nothing, order::Ordering=Forward)
    # Explicit branching because the compiler can't optimize away the
    # type instability of the `ord` call with Bool `rev` parameter.
    if rev === true
        issorted(itr, ord(lt, by, true, order))
    else
        issorted(itr, ord(lt, by, nothing, order))
    end
end

#@ base/sort.jl:97-108
function partialsort!(v::AbstractVector, k::Union{Integer,OrdinalRange}, o::Ordering; scratch::Union{Nothing, Vector} = nothing)
    # TODO move k from `alg` to `kw`
    # Don't perform InitialOptimizations before Bracketing. The optimizations take O(n)
    # time and so does the whole sort. But do perform them before recursive calls because
    # that can cause significant speedups when the target range is large so the runtime is
    # dominated by k log k and the optimizations runs in O(k) time.
    _sort!(v, BoolOptimization(
        Small{12}( # Very small inputs should go straight to insertion sort
            BracketedSort(k))),
        o, (; scratch))
    maybeview(v, k)
end

#@ base/sort.jl:166-168
partialsort!(v::AbstractVector, k::Union{Integer,OrdinalRange};
             lt=isless, by=identity, rev::Union{Bool,Nothing}=nothing, order::Ordering=Forward, kws...) =
    partialsort!(v, k, ord(lt,by,rev,order); kws...)

#@ base/sort.jl:176-177
partialsort(v::AbstractVector, k::Union{Integer,OrdinalRange}; kws...) =
    partialsort!(copymutable(v), k; kws...)

#@ base/sort.jl:184-199
function searchsortedfirst(v::AbstractVector, x, lo::T, hi::T, o::Ordering)::keytype(v) where T<:Integer
    hi = hi + T(1)
    len = hi - lo
    while len != 0
        half_len = len >>> 0x01
        m = lo + half_len
        if lt(o, @inbounds(v[m]), x)
            lo = m + 1
            len -= half_len + 1
        else
            hi = m
            len = half_len
        end
    end
    return lo
end

#@ base/sort.jl:203-216
function searchsortedlast(v::AbstractVector, x, lo::T, hi::T, o::Ordering)::keytype(v) where T<:Integer
    u = T(1)
    lo = lo - u
    hi = hi + u
    while lo != hi - u
        m = midpoint(lo, hi)
        if lt(o, x, @inbounds(v[m]))
            hi = m
        else
            lo = m
        end
    end
    return lo
end

#@ base/sort.jl:221-238
function searchsorted(v::AbstractVector, x, ilo::T, ihi::T, o::Ordering)::UnitRange{keytype(v)} where T<:Integer
    u = T(1)
    lo = ilo - u
    hi = ihi + u
    while lo != hi - u
        m = midpoint(lo, hi)
        if lt(o, @inbounds(v[m]), x)
            lo = m
        elseif lt(o, x, @inbounds(v[m]))
            hi = m
        else
            a = searchsortedfirst(v, x, lo+u, m, o)
            b = searchsortedlast(v, x, m, hi-u, o)
            return a : b
        end
    end
    return (lo + 1) : (hi - 1)
end

#@ base/sort.jl:241-241
const FastRangeOrderings = Union{DirectOrdering,Lt{typeof(<)},ReverseOrdering{Lt{typeof(<)}}}

#@ base/sort.jl:243-254
function searchsortedlast(a::AbstractRange{<:Real}, x::Real, o::FastRangeOrderings)::keytype(a)
    require_one_based_indexing(a)
    f, h, l = first(a), step(a), last(a)
    if lt(o, x, f)
        0
    elseif h == 0 || !lt(o, x, l)
        length(a)
    else
        n = round(Integer, (x - f) / h + 1)
        lt(o, x, a[n]) ? n - 1 : n
    end
end

#@ base/sort.jl:256-267
function searchsortedfirst(a::AbstractRange{<:Real}, x::Real, o::FastRangeOrderings)::keytype(a)
    require_one_based_indexing(a)
    f, h, l = first(a), step(a), last(a)
    if !lt(o, f, x)
        1
    elseif h == 0 || lt(o, l, x)
        length(a) + 1
    else
        n = round(Integer, (x - f) / h + 1)
        lt(o, a[n], x) ? n + 1 : n
    end
end

#@ base/sort.jl:269-283
function searchsortedlast(a::AbstractRange{<:Integer}, x::Real, o::FastRangeOrderings)::keytype(a)
    require_one_based_indexing(a)
    f, h, l = first(a), step(a), last(a)
    if lt(o, x, f)
        0
    elseif h == 0 || !lt(o, x, l)
        length(a)
    else
        if !(o isa ReverseOrdering)
            fld(maybe_unsigned(floor(Integer, x) - f), uabs(h)) + 1
        else
            fld(maybe_unsigned(f - ceil(Integer, x)), uabs(h)) + 1
        end
    end
end

#@ base/sort.jl:285-299
function searchsortedfirst(a::AbstractRange{<:Integer}, x::Real, o::FastRangeOrderings)::keytype(a)
    require_one_based_indexing(a)
    f, h, l = first(a), step(a), last(a)
    if !lt(o, f, x)
        1
    elseif h == 0 || lt(o, l, x)
        length(a) + 1
    else
        if !(o isa ReverseOrdering)
            cld(maybe_unsigned(ceil(Integer, x) - f), uabs(h)) + 1
        else
            cld(maybe_unsigned(f - floor(Integer, x)), uabs(h)) + 1
        end
    end
end

#@ base/sort.jl:301-302
searchsorted(a::AbstractRange{<:Real}, x::Real, o::FastRangeOrderings) =
    searchsortedfirst(a, x, o) : searchsortedlast(a, x, o)

#@ base/sort.jl:304-311 made 306 in Sort
searchsortedfirst(v::AbstractVector, x, o::Ordering) = searchsortedfirst(v, x, firstindex(v), lastindex(v), o)

#@ base/sort.jl:304-311 made 308 in Sort
searchsortedfirst(v::AbstractVector, x; lt = isless, by = identity, rev::Union{Bool, Nothing} = nothing, order::Ordering = Forward) = searchsortedfirst(v, x, ord(lt, by, rev, order))

#@ base/sort.jl:304-311 made 306 in Sort
searchsortedlast(v::AbstractVector, x, o::Ordering) = searchsortedlast(v, x, firstindex(v), lastindex(v), o)

#@ base/sort.jl:304-311 made 308 in Sort
searchsortedlast(v::AbstractVector, x; lt = isless, by = identity, rev::Union{Bool, Nothing} = nothing, order::Ordering = Forward) = searchsortedlast(v, x, ord(lt, by, rev, order))

#@ base/sort.jl:304-311 made 306 in Sort
searchsorted(v::AbstractVector, x, o::Ordering) = searchsorted(v, x, firstindex(v), lastindex(v), o)

#@ base/sort.jl:304-311 made 308 in Sort
searchsorted(v::AbstractVector, x; lt = isless, by = identity, rev::Union{Bool, Nothing} = nothing, order::Ordering = Forward) = searchsorted(v, x, ord(lt, by, rev, order))

#@ base/sort.jl:464-464
function insorted end

#@ base/sort.jl:465-465
insorted(x, v::AbstractVector; kw...) = !isempty(searchsorted(v, x; kw...))

#@ base/sort.jl:503-506
function make_scratch(scratch::Nothing, T::Type, len::Integer)
    s = Vector{T}(undef, len)
    s, s
end

#@ base/sort.jl:507-510
function make_scratch(scratch::Vector{T}, ::Type{T}, len::Integer) where T
    len > length(scratch) && resize!(scratch, len)
    scratch, scratch
end

#@ base/sort.jl:511-517
function make_scratch(scratch::Vector, T::Type, len::Integer)
    isbitstype(eltype(scratch)) && isbitstype(T) || return make_scratch(nothing, T, len)
    len_bytes = len * sizeof(T)
    len_scratch = div(len_bytes, sizeof(eltype(scratch)))
    len_scratch > length(scratch) && resize!(scratch, len_scratch)
    scratch, reinterpret(T, scratch)
end

#@ base/sort.jl:543-543
function _sort! end

#@ base/sort.jl:556-558
struct SubArrayOptimization{T <: Algorithm} <: Algorithm
    next::T
end

#@ base/sort.jl:560-560
_sort!(v::AbstractVector, a::SubArrayOptimization, o::Ordering, kw) = _sort!(v, a.next, o, kw)

#@ base/sort.jl:586-588
struct MissingOptimization{T <: Algorithm} <: Algorithm
    next::T
end

#@ base/sort.jl:621-635
function send_to_end!(f::F, v::AbstractVector; lo=firstindex(v), hi=lastindex(v)) where F <: Function
    i = lo
    @inbounds while i <= hi && !f(v[i])
        i += 1
    end
    j = i + 1
    @inbounds while j <= hi
        if !f(v[j])
            v[i], v[j] = v[j], v[i]
            i += 1
        end
        j += 1
    end
    i - 1
end

#@ base/sort.jl:646-647
@inline send_to_end!(f::F, v::AbstractVector, ::ForwardOrdering, end_stable=false; lo, hi) where F <: Function =
    end_stable ? (lo, hi-send_to_end!(!f, view(v, hi:-1:lo))) : (lo, send_to_end!(f, v; lo, hi))

#@ base/sort.jl:648-649
@inline send_to_end!(f::F, v::AbstractVector, ::ReverseOrdering, end_stable=false; lo, hi) where F <: Function =
    end_stable ? (send_to_end!(!f, v; lo, hi)+1, hi) : (hi-send_to_end!(f, view(v, hi:-1:lo))+1, hi)

#@ base/sort.jl:652-687 signature
function _sort!(v::AbstractVector, a::MissingOptimization, o::Ordering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:700-702
struct IEEEFloatOptimization{T <: Algorithm} <: Algorithm
    next::T
end

#@ base/sort.jl:704-704
after_zero(::ForwardOrdering, x) = !signbit(x)

#@ base/sort.jl:705-705
after_zero(::ReverseOrdering, x) = signbit(x)

#@ base/sort.jl:706-706
is_concrete_IEEEFloat(T::Type) = T <: Base.IEEEFloat && isconcretetype(T)

#@ base/sort.jl:707-732 signature
function _sort!(v::AbstractVector, a::IEEEFloatOptimization, o::Ordering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:743-745
struct BoolOptimization{T <: Algorithm} <: Algorithm
    next::T
end

#@ base/sort.jl:746-746
_sort!(v::AbstractVector, a::BoolOptimization, o::Ordering, kw) = _sort!(v, a.next, o, kw)

#@ base/sort.jl:747-759 signature
function _sort!(v::AbstractVector{Bool}, ::BoolOptimization, o::Ordering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:771-774
struct IsUIntMappable{T <: Algorithm, U <: Algorithm} <: Algorithm
    yes::T
    no::U
end

#@ base/sort.jl:775-781
function _sort!(v::AbstractVector, a::IsUIntMappable, o::Ordering, kw)
    if UIntMappable(eltype(v), o) !== nothing
        _sort!(v, a.yes, o, kw)
    else
        _sort!(v, a.no, o, kw)
    end
end

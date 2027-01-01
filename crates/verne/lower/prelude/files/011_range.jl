# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/range.jl:819-874 made 829
function length(r::OrdinalRange{T}) where T <: Union{Int128, Int64, UInt128, UInt64}
    s = step(r)
    diff = last(r) -% first(r)
    isempty(r) && return zero(diff)
    a = div(unsigned(flipsign(diff, s)), s) % typeof(diff)
    return flipsign(a, s) + oneunit(a)
end

#@ base/range.jl:819-874 made 840
function checked_length(r::OrdinalRange{T}) where T <: Union{Int128, Int64, UInt128, UInt64}
    s = step(r)
    (stop, start) = (last(r), first(r))
    ET = promote_type(typeof(stop), typeof(start))
    isempty(r) && return zero(ET)
    if s > 1
        diff = stop -% start
        a = convert(ET, div(unsigned(diff), s))
    elseif s < -1
        diff = start -% stop
        a = convert(ET, div(unsigned(diff), -s))
    elseif s > 0
        a = convert(ET, div(checked_sub(stop, start), s))
    else
        a = convert(ET, div(checked_sub(start, stop), -s))
    end
    return checked_add(a, oneunit(a))
end

#@ base/range.jl:819-874 made 859
firstindex(r::StepRange{<:Union{Int128, Int64, UInt128, UInt64}, <:Union{Int128, Int16, Int32, Int64, Int8, UInt128, UInt16, UInt32, UInt64, UInt8}}) = one(last(r) - first(r))

#@ base/range.jl:819-874 made 862
function length(r::OrdinalRange{<:Union{Int16, Int32, Int8, UInt16, UInt32, UInt8}})
    s = step(r)
    isempty(r) && return 0
    return Int(div(Int(last(r)) - Int(first(r)), s)) + 1
end

#@ base/range.jl:819-874 made 868
length(r::AbstractUnitRange{<:Union{Int16, Int32, Int8, UInt16, UInt32, UInt8}}) = (Int(last(r)) - Int(first(r))) + 1

#@ base/range.jl:819-874 made 869
length(r::OneTo{<:Union{Int16, Int32, Int8, UInt16, UInt32, UInt8}}) = Int(r.stop)

#@ base/range.jl:819-874 made 870
checked_length(r::OrdinalRange{<:Union{Int16, Int32, Int8, UInt16, UInt32, UInt8}}) = length(r)

#@ base/range.jl:819-874 made 871
checked_length(r::AbstractUnitRange{<:Union{Int16, Int32, Int8, UInt16, UInt32, UInt8}}) = length(r)

#@ base/range.jl:819-874 made 872
checked_length(r::OneTo{<:Union{Int16, Int32, Int8, UInt16, UInt32, UInt8}}) = length(r)

#@ base/range.jl:819-874 made 873
firstindex(::StepRange{<:Union{Int16, Int32, Int8, UInt16, UInt32, UInt8}, <:Union{Int128, Int16, Int32, Int64, Int8, UInt128, UInt16, UInt32, UInt64, UInt8}}) = 1

#@ base/range.jl:876-876
first(r::OrdinalRange{T}) where {T} = convert(T, r.start)

#@ base/range.jl:877-877
first(r::OneTo{T}) where {T} = oneunit(T)

#@ base/range.jl:878-878
first(r::StepRangeLen) = unsafe_getindex(r, 1)

#@ base/range.jl:879-879
first(r::LinRange) = r.start

#@ base/range.jl:881-884
function first(r::OneTo, n::Integer)
    n < 0 && throw(ArgumentError("Number of elements must be non-negative"))
    OneTo(oftype(r.stop, min(r.stop, n)))
end

#@ base/range.jl:886-886
last(r::OrdinalRange{T}) where {T} = convert(T, r.stop) # via steprange_last

#@ base/range.jl:887-887
last(r::StepRangeLen) = unsafe_getindex(r, length(r))

#@ base/range.jl:888-888
last(r::LinRange) = r.stop

#@ base/range.jl:890-890
minimum(r::AbstractUnitRange) = isempty(r) ? throw(ArgumentError("range must be non-empty")) : first(r)

#@ base/range.jl:891-891
maximum(r::AbstractUnitRange) = isempty(r) ? throw(ArgumentError("range must be non-empty")) : last(r)

#@ base/range.jl:892-892
minimum(r::AbstractRange)  = isempty(r) ? throw(ArgumentError("range must be non-empty")) : min(first(r), last(r))

#@ base/range.jl:893-893
maximum(r::AbstractRange)  = isempty(r) ? throw(ArgumentError("range must be non-empty")) : max(first(r), last(r))

#@ base/range.jl:902-910
function argmin(r::AbstractRange)
    if isempty(r)
        throw(ArgumentError("range must be non-empty"))
    elseif step(r) > 0
        firstindex(r)
    else
        lastindex(r)
    end
end

#@ base/range.jl:919-927
function argmax(r::AbstractRange)
    if isempty(r)
        throw(ArgumentError("range must be non-empty"))
    elseif step(r) > 0
        lastindex(r)
    else
        firstindex(r)
    end
end

#@ base/range.jl:929-929
extrema(r::AbstractRange) = (minimum(r), maximum(r))

#@ base/range.jl:932-932
copy(r::AbstractRange) = r

#@ base/range.jl:937-942
function iterate(r::Union{StepRangeLen,LinRange}, i::Integer=zero(length(r)))
    @inline
    i += oneunit(i)
    length(r) < i && return nothing
    unsafe_getindex(r, i), i
end

#@ base/range.jl:944-944
iterate(r::OrdinalRange) = isempty(r) ? nothing : (first(r), first(r))

#@ base/range.jl:946-951
function iterate(r::OrdinalRange{T}, i) where {T}
    @inline
    i == last(r) && return nothing
    next = convert(T, i + step(r))
    (next, next)
end

#@ base/range.jl:955-958
function isassigned(r::AbstractRange, i::Integer)
    i isa Bool && throw(ArgumentError("invalid index: $i of type Bool"))
    firstindex(r) <= i <= lastindex(r)
end

#@ base/range.jl:961-964
function _getindex(v::AbstractRange, i::Integer)
    @boundscheck checkbounds(v, i)
    unsafe_getindex(v, i)
end

#@ base/range.jl:966-966
_in_unit_range(v::UnitRange, val, i::Integer) = i > 0 && val <= v.stop && val >= v.start

#@ base/range.jl:968-972
function _getindex(v::UnitRange{T}, i::Integer) where T
    val = convert(T, v.start + (i - oneunit(i)))
    @boundscheck _in_unit_range(v, val, i) || throw_boundserror(v, i)
    val
end

#@ base/range.jl:974-975
const OverflowSafe = Union{Bool,Int8,Int16,Int32,Int64,Int128,
                           UInt8,UInt16,UInt32,UInt64,UInt128}

#@ base/range.jl:977-981
function _getindex(v::UnitRange{T}, i::Integer) where {T<:OverflowSafe}
    val = v.start + (i - oneunit(i))
    @boundscheck _in_unit_range(v, val, i) || throw_boundserror(v, i)
    val % T
end

#@ base/range.jl:983-988 made 984
function checkbounds(::Type{Bool}, v::StepRange{<:Union{Int16, Int32, Int64, Int8, UInt16, UInt32, UInt64, UInt8}, <:Union{Int16, Int32, Int64, Int8, UInt16, UInt32, UInt64, UInt8}}, i::Union{Int16, Int32, Int64, Int8, UInt16, UInt32, UInt64, UInt8})
    res = widemul(step(v), i - oneunit(i)) + first(v)
    (0 < i) & ifelse(0 < step(v), res <= last(v), res >= last(v))
end

#@ base/range.jl:993-993
unsafe_getindex(v::OneTo{T}, i::Integer) where T = convert(T, i)

#@ base/range.jl:994-994
unsafe_getindex(v::AbstractRange{T}, i::Integer) where T = convert(T, first(v) + (i - oneunit(i))*step_hp(v))

#@ base/range.jl:995-998
function unsafe_getindex(r::StepRangeLen{T}, i::Integer) where T
    u = oftype(r.offset, i) - r.offset
    convert(T, (r.ref + u*r.step))
end

#@ base/range.jl:999-999
unsafe_getindex(r::LinRange, i::Integer) = lerpi(i-oneunit(i), r.lendiv, r.start, r.stop)

#@ base/range.jl:1001-1001
lerpi(j::Integer, d::Integer, a::T, b::T) where {T<:Number} = T(_lerp(j/d, a, b))

#@ base/range.jl:1003-1009
function _lerp(t, a, b)
    s = one(t)
    a, b = s*a, s*b
    Δ = b - a
    x = ifelse(isfinite(Δ), a + t*Δ, (s-t)*a + t*b)
    return ifelse(t == s, b, x)
end

#@ base/range.jl:1013-1013
getindex(r::AbstractRange, ::Colon) = copy(r)

#@ base/range.jl:1015-1024
function _empty_stop(start, step)
    if step > zero(step)
        stop = start - oneunit(step)
        stop < start && return stop
    else
        stop = start + oneunit(step)
        stop > start && return stop
    end
    throw(OverflowError(LazyString("cannot represent an empty range starting at ", start)))
end

#@ base/range.jl:1026-1039
function getindex(r::AbstractUnitRange, s::AbstractUnitRange{T}) where {T<:Integer}
    @inline
    @boundscheck checkbounds(r, s)

    if T === Bool
        return range(first(s) ? first(r) : last(r), length = last(s))
    else
        f = first(r)
        start = oftype(f, f + first(s) - firstindex(r))
        len = length(s)
        stop = oftype(f, isempty(s) ? _empty_stop(start, step(r)) : _range_wrapping_add(start, len - oneunit(len)))
        return range(start, stop)
    end
end

#@ base/range.jl:1041-1045
function getindex(r::OneTo{T}, s::OneTo) where T
    @inline
    @boundscheck checkbounds(r, s)
    return OneTo(T(s.stop))
end

#@ base/range.jl:1047-1062
function getindex(r::AbstractUnitRange, s::StepRange{T}) where {T<:Integer}
    @inline
    @boundscheck checkbounds(r, s)

    if T === Bool
        len = count(s)
        return range(first(s) ? first(r) : last(r), step=oneunit(eltype(r)), length=len)
    else
        f = first(r)
        start = oftype(f, f + s.start - firstindex(r))
        st = step(s)
        len = length(s)
        stop = oftype(f, isempty(s) ? _empty_stop(start, st) : start + (len - oneunit(len)) * st)
        return range(start, stop; step=st)
    end
end

#@ base/range.jl:1064-1086
function getindex(r::StepRange, s::AbstractRange{T}) where {T<:Integer}
    @inline
    @boundscheck checkbounds(r, s)

    if T === Bool
        # treat as a zero, one, or two-element vector, where at most one element is true
        # staying inbounds on the original range (preserving either start or
        # stop as either stop or start, depending on the length)
        st = step(s)
        nonempty = st > zero(st) ? last(s) : first(s)
        # n.b. isempty(r) implies isempty(r) which means !nonempty and !first(s)
        range((first(s) ⊻ nonempty) ⊻ isempty(r) ? last(r) : first(r), step=step(r), length=Int(nonempty))
    else
        f = r.start
        fs = first(s)
        st = r.step
        start = oftype(f, f + (fs - firstindex(r)) * st)
        st *= step(s)
        len = length(s)
        stop = oftype(f, isempty(s) ? _empty_stop(start, st) : start + (len - oneunit(len)) * st)
        return range(start, stop; step=st)
    end
end

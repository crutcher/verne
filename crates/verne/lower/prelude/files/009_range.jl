# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/range.jl:410-410
steprange_last_empty(start, step, stop) = stop

#@ base/range.jl:413-413
StepRange(start::T, step::S, stop::T) where {T,S} = StepRange{T,S}(start, step, stop)

#@ base/range.jl:434-438
struct UnitRange{T<:Real} <: AbstractUnitRange{T}
    start::T
    stop::T
    UnitRange{T}(start::T, stop::T) where {T<:Real} = new(start, unitrange_last(start, stop))
end

#@ base/range.jl:439-439
UnitRange{T}(start, stop) where {T<:Real} = UnitRange{T}(convert(T, start), convert(T, stop))

#@ base/range.jl:440-440
UnitRange(start::T, stop::T) where {T<:Real} = UnitRange{T}(start, stop)

#@ base/range.jl:441-445
function UnitRange(start, stop)
    startstop_promoted = promote(start, stop)
    not_sametype((start, stop), startstop_promoted)
    UnitRange(startstop_promoted...)
end

#@ base/range.jl:448-450
unitrange_last(start::Integer, stop::Integer) =
    stop >= start ? stop : convert(typeof(stop),
        _range_wrapping_sub(start, oneunit(_range_wrapping_sub(start, stop))))

#@ base/range.jl:452-454
unitrange_last(start, stop) =
    stop >= start ? convert(typeof(stop), start + floor(stop - start)) :
                    convert(typeof(stop), start - oneunit(start - stop))

#@ base/range.jl:456-456
unitrange(x::AbstractUnitRange) = UnitRange(x) # convenience conversion for promoting the range type

#@ base/range.jl:458-475
if isdefined(Main, :Base)
    # Constant-fold-able indexing into tuples to functionally expose Base.tail and Base.front
    function getindex(@nospecialize(t::Tuple), r::AbstractUnitRange)
        @inline
        require_one_based_indexing(r)
        if length(r) <= 10
            return ntuple(i -> t[i + first(r) - 1], length(r))
        elseif first(r) == 1
            last(r) == length(t)   && return t
            last(r) == length(t)-1 && return front(t)
            last(r) == length(t)-2 && return front(front(t))
        elseif last(r) == length(t)
            first(r) == 2 && return tail(t)
            first(r) == 3 && return tail(tail(t))
        end
        return (eltype(t)[t[ri] for ri in r]...,)
    end
end

#@ base/range.jl:485-485
abstract type AbstractOneTo{T} <: AbstractUnitRange{T} end

#@ base/range.jl:494-513
struct OneTo{T<:Integer} <: AbstractOneTo{T}
    stop::T # invariant: stop >= zero(stop)
    function OneTo{T}(stop) where {T<:Integer}
        throwbool(r)  = (@noinline; throw(ArgumentError("invalid index: $r of type Bool")))
        T === Bool && throwbool(stop)
        return new(max(zero(T), stop))
    end

    function OneTo{T}(r::AbstractRange) where {T<:Integer}
        throwstart(r) = (@noinline; throw(ArgumentError("first element must be 1, got $(first(r))")))
        throwstep(r)  = (@noinline; throw(ArgumentError("step must be 1, got $(step(r))")))
        throwbool(r)  = (@noinline; throw(ArgumentError("invalid index: $r of type Bool")))
        first(r) == 1 || throwstart(r)
        step(r)  == 1 || throwstep(r)
        T === Bool && throwbool(r)
        return new(max(zero(T), last(r)))
    end

    global unchecked_oneto(stop::Integer) = new{typeof(stop)}(stop)
end

#@ base/range.jl:514-514
OneTo(stop::T) where {T<:Integer} = OneTo{T}(stop)

#@ base/range.jl:515-515
OneTo(r::AbstractRange{T}) where {T<:Integer} = OneTo{T}(r)

#@ base/range.jl:516-516
oneto(r) = OneTo(r)

#@ base/range.jl:536-553
struct StepRangeLen{T,R,S,L<:Integer} <: AbstractRange{T}
    ref::R       # reference value (might be smallest-magnitude value in the range)
    step::S      # step value
    len::L       # length of the range
    offset::L    # the index of ref

    function StepRangeLen{T,R,S,L}(ref::R, step::S, len::Integer, offset::Integer = 1) where {T,R,S,L}
        if T <: Integer && !isinteger(ref + step)
            throw(ArgumentError("StepRangeLen{<:Integer} cannot have non-integer step"))
        end
        len = convert(L, len)
        len >= zero(len) || throw(ArgumentError("length cannot be negative, got $len"))
        offset = convert(L, offset)
        L1 = oneunit(typeof(len))
        L1 <= offset <= max(L1, len) || throw(ArgumentError("StepRangeLen: offset must be in [1,$len], got $offset"))
        return new(ref, step, len, offset)
    end
end

#@ base/range.jl:557-558
StepRangeLen(ref::R, step::S, len::Integer, offset::Integer = 1) where {R,S} =
    StepRangeLen{typeof(ref+zero(step)),R,S,promote_type(Int,typeof(len))}(ref, step, len, offset)

#@ base/range.jl:600-619
struct LinRange{T,L<:Integer} <: AbstractRange{T}
    start::T
    stop::T
    len::L
    lendiv::L

    function LinRange{T,L}(start::T, stop::T, len::L) where {T,L<:Integer}
        len >= 0 || throw(ArgumentError("range($start, stop=$stop, length=$len): negative length"))
        onelen = oneunit(typeof(len))
        if len == onelen
            start == stop || throw(ArgumentError("range($start, stop=$stop, length=$len): endpoints differ"))
            return new(start, stop, len, len)
        end
        lendiv = max(len - onelen, onelen)
        if T <: Integer && !iszero(mod(stop-start, lendiv))
            throw(ArgumentError("LinRange{<:Integer} cannot have non-integer step"))
        end
        return new(start, stop, len, lendiv)
    end
end

#@ base/range.jl:621-623
function LinRange{T,L}(start, stop, len::Integer) where {T,L}
    LinRange{T,L}(convert(T, start), convert(T, stop), convert(L, len))
end

#@ base/range.jl:629-632
function LinRange(start, stop, len::Integer)
    T = typeof((zero(stop) - zero(start)) / oneunit(len))
    LinRange{T}(start, stop, len)
end

#@ base/range.jl:634-635
range_start_stop_length(start, stop, len::Integer) =
    range_start_stop_length(promote(start, stop)..., len)

#@ base/range.jl:636-636
range_start_stop_length(start::T, stop::T, len::Integer) where {T} = LinRange(start, stop, len)

#@ base/range.jl:637-638
range_start_stop_length(start::T, stop::T, len::Integer) where {T<:Integer} =
    _linspace(float(T), start, stop, len)

#@ base/range.jl:641-641
_linspace(::Type{T}, start::Integer, stop::Integer, len::Integer) where T = LinRange{T}(start, stop, len)

#@ base/range.jl:714-714
length(r::AbstractRange) = error("length implementation missing") # catch mistakes

#@ base/range.jl:715-715
size(r::AbstractRange) = (@inline; (length(r),))

#@ base/range.jl:717-719
isempty(r::StepRange) =
    # steprange_last(r.start, r.step, r.stop) == r.stop
    _isemptyrange(r.start, r.step, r.stop)

#@ base/range.jl:720-720
isempty(r::AbstractUnitRange) = first(r) > last(r)

#@ base/range.jl:721-721
isempty(r::StepRangeLen) = length(r) == 0

#@ base/range.jl:722-722
isempty(r::LinRange) = length(r) == 0

#@ base/range.jl:744-744
step(r::StepRange) = r.step

#@ base/range.jl:745-745
step(r::AbstractUnitRange{T}) where {T} = oneunit(T) - zero(T)

#@ base/range.jl:746-746
step(r::AbstractUnitRange{Bool}) = true

#@ base/range.jl:747-747
step(r::StepRangeLen) = r.step

#@ base/range.jl:749-749
step(r::LinRange) = (last(r)-first(r))/r.lendiv

#@ base/range.jl:752-752
step_hp(r::StepRangeLen) = r.step

#@ base/range.jl:753-753
step_hp(r::AbstractRange) = step(r)

#@ base/range.jl:756-756
has_offset_axes(::StepRange) = false

#@ base/range.jl:760-775
function checked_length(r::OrdinalRange{T}) where T
    s = step(r)
    start = first(r)
    if isempty(r)
        return Integer(div(start - start, oneunit(s)))
    end
    stop = last(r)
    if isless(s, zero(s))
        diff = checked_sub(start, stop)
        s = -s
    else
        diff = checked_sub(stop, start)
    end
    a = div(diff, s)
    return Integer(checked_add(a, oneunit(a)))
end

#@ base/range.jl:777-784
function checked_length(r::AbstractUnitRange{T}) where T
    # compiler optimization: remove dead cases from above
    if isempty(r)
        return Integer(first(r) - first(r))
    end
    a = checked_sub(last(r), first(r))
    return Integer(checked_add(a, oneunit(a)))
end

#@ base/range.jl:786-801
function length(r::OrdinalRange{T}) where T
    s = step(r)
    start = first(r)
    if isempty(r)
        return Integer(div(start - start, oneunit(s)))
    end
    stop = last(r)
    if isless(s, zero(s))
        diff = start - stop
        s = -s
    else
        diff = stop - start
    end
    a = div(diff, s)
    return Integer(a + oneunit(a))
end

#@ base/range.jl:803-813
function length(r::AbstractUnitRange{T}) where T
    @inline
    start, stop = first(r), last(r)
    a = oneunit(zero(stop) - zero(start))
    if a isa Signed || stop >= start
        a += stop - start # Signed are allowed to go negative
    else
        a = zero(a) # Unsigned don't necessarily underflow
    end
    return Integer(a)
end

#@ base/range.jl:815-815
length(r::OneTo) = Integer(r.stop - zero(r.stop))

#@ base/range.jl:816-816
length(r::StepRangeLen) = r.len

#@ base/range.jl:817-817
length(r::LinRange) = r.len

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

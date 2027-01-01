# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/range.jl:3-3
(:)(a::Real, b::Real) = (:)(promote(a, b)...)

#@ base/range.jl:5-5
(:)(start::T, stop::T) where {T<:Real} = UnitRange{T}(start, stop)

#@ base/range.jl:7-7
(:)(start::T, stop::T) where {T} = (:)(start, oftype(stop >= start ? stop - start : start - stop, 1), stop)

#@ base/range.jl:10-11
(:)(start::A, step, stop::C) where {A<:Real, C<:Real} =
    (:)(convert(promote_type(A, C), start), step, convert(promote_type(A, C), stop))

#@ base/range.jl:14-14
(:)(a::T, b::T) where {T<:AbstractFloat} = (:)(a, T(1), b)

#@ base/range.jl:16-16
(:)(a::T, b::AbstractFloat, c::T) where {T<:Real} = (:)(promote(a, b, c)...)

#@ base/range.jl:17-17
(:)(a::T, b::AbstractFloat, c::T) where {T<:AbstractFloat} = (:)(promote(a, b, c)...)

#@ base/range.jl:18-18
(:)(a::T, b::Real, c::T) where {T<:AbstractFloat} = (:)(promote(a, b, c)...)

#@ base/range.jl:20-21
(:)(start::T, step::T, stop::T) where {T<:AbstractFloat} =
    _colon(OrderStyle(T), ArithmeticStyle(T), start, step, stop)

#@ base/range.jl:22-23
(:)(start::T, step::T, stop::T) where {T<:Real} =
    _colon(OrderStyle(T), ArithmeticStyle(T), start, step, stop)

#@ base/range.jl:24-24
_colon(::Ordered, ::Any, start::T, step, stop::T) where {T} = StepRange(start, step, stop)

#@ base/range.jl:26-27
_colon(::Ordered, ::ArithmeticRounds, start::T, step, stop::T) where {T} =
    StepRangeLen(start, step, _colon_length(start, step, stop))

#@ base/range.jl:28-29
_colon(::Any, ::Any, start::T, step, stop::T) where {T} =
    StepRangeLen(start, step, _colon_length(start, step, stop))

#@ base/range.jl:30-35
function _colon_length(start, step, stop)
    # avoid computing `stop - start` for empty ranges, but keep the type of the length
    empty = _isemptyrange(start, step, stop)
    len = convert(Integer, fld((empty ? start : stop) - start, step)) + 1
    return empty ? zero(len) : len
end

#@ base/range.jl:37-38
const _RangeWrappingInteger = Union{
    Int8, UInt8, Int16, UInt16, Int32, UInt32, Int64, UInt64, Int128, UInt128}

#@ base/range.jl:40-40
_range_wrapping_add(x::_RangeWrappingInteger, y::_RangeWrappingInteger) = x +% y

#@ base/range.jl:41-41
_range_wrapping_add(x, y) = x + y

#@ base/range.jl:42-42
_range_wrapping_sub(x::_RangeWrappingInteger, y::_RangeWrappingInteger) = x -% y

#@ base/range.jl:43-43
_range_wrapping_sub(x, y) = x - y

#@ base/range.jl:44-44
_range_wrapping_mul(x::_RangeWrappingInteger, y::_RangeWrappingInteger) = x *% y

#@ base/range.jl:45-45
_range_wrapping_mul(x, y) = x * y

#@ base/range.jl:70-70
(:)(start::T, step, stop::T) where {T} = _colon(start, step, stop)

#@ base/range.jl:71-71
(:)(start::T, step, stop::T) where {T<:Real} = _colon(start, step, stop)

#@ base/range.jl:74-77
function _colon(start::T, step, stop::T) where T
    T′ = typeof(start+zero(step))
    StepRange(convert(T′,start), step, convert(T′,stop))
end

#@ base/range.jl:171-171
function range end

#@ base/range.jl:176-176
range(start, stop, length::Integer) = _range(start, nothing, stop, length)

#@ base/range.jl:181-181
_range(start::Nothing, step::Nothing, stop::Nothing, len::Nothing) = range_error(start, step, stop, len)

#@ base/range.jl:182-182
_range(start::Nothing, step::Nothing, stop::Nothing, len::Any    ) = range_length(len)

#@ base/range.jl:183-183
_range(start::Nothing, step::Nothing, stop::Any    , len::Nothing) = range_stop(stop)

#@ base/range.jl:184-184
_range(start::Nothing, step::Nothing, stop::Any    , len::Any    ) = range_stop_length(stop, len)

#@ base/range.jl:185-185
_range(start::Nothing, step::Any    , stop::Nothing, len::Nothing) = range_error(start, step, stop, len)

#@ base/range.jl:186-186
_range(start::Nothing, step::Any    , stop::Nothing, len::Any    ) = range_error(start, step, stop, len)

#@ base/range.jl:187-187
_range(start::Nothing, step::Any    , stop::Any    , len::Nothing) = range_error(start, step, stop, len)

#@ base/range.jl:188-188
_range(start::Nothing, step::Any    , stop::Any    , len::Any    ) = range_step_stop_length(step, stop, len)

#@ base/range.jl:189-189
_range(start::Any    , step::Nothing, stop::Nothing, len::Nothing) = range_error(start, step, stop, len)

#@ base/range.jl:190-190
_range(start::Any    , step::Nothing, stop::Nothing, len::Any    ) = range_start_length(start, len)

#@ base/range.jl:191-191
_range(start::Any    , step::Nothing, stop::Any    , len::Nothing) = range_start_stop(start, stop)

#@ base/range.jl:192-192
_range(start::Any    , step::Nothing, stop::Any    , len::Any    ) = range_start_stop_length(start, stop, len)

#@ base/range.jl:193-193
_range(start::Any    , step::Any    , stop::Nothing, len::Nothing) = range_error(start, step, stop, len)

#@ base/range.jl:194-194
_range(start::Any    , step::Any    , stop::Nothing, len::Any    ) = range_start_step_length(start, step, len)

#@ base/range.jl:195-195
_range(start::Any    , step::Any    , stop::Any    , len::Nothing) = range_start_step_stop(start, step, stop)

#@ base/range.jl:196-196
_range(start::Any    , step::Any    , stop::Any    , len::Any    ) = range_error(start, step, stop, len)

#@ base/range.jl:199-199
range_length(len::Integer) = OneTo(len)

#@ base/range.jl:202-202
range_stop(stop) = range_start_stop(oftype(stop, 1), stop)

#@ base/range.jl:203-203
range_stop(stop::Integer) = range_length(stop)

#@ base/range.jl:205-212
function range_step_stop_length(step, a, len::Integer)
    start = _range_wrapping_sub(a, _range_wrapping_mul(step, len - oneunit(len)))
    if start isa Signed
        # overflow in recomputing length from stop is okay
        return StepRange{typeof(start),typeof(step)}(start, step, convert(typeof(start), a))
    end
    return StepRangeLen{typeof(start),typeof(start),typeof(step)}(start, step, len)
end

#@ base/range.jl:215-223
function range_stop_length(a, len::Integer)
    step = oftype(a - a, 1) # assert that step is representable
    start = _range_wrapping_sub(a, len - oneunit(len))
    if start isa Signed
        # overflow in recomputing length from stop is okay
        return UnitRange(start, oftype(start, a))
    end
    return StepRangeLen{typeof(start),typeof(start),typeof(step)}(start, step, len)
end

#@ base/range.jl:226-234
function range_start_length(a, len::Integer)
    step = oftype(a - a, 1) # assert that step is representable
    stop = _range_wrapping_add(a, len - oneunit(len))
    if stop isa Signed
        # overflow in recomputing length from stop is okay
        return UnitRange(oftype(stop, a), stop)
    end
    return StepRangeLen{typeof(stop),typeof(a),typeof(step)}(a, step, len)
end

#@ base/range.jl:236-236
range_start_stop(start, stop) = start:stop

#@ base/range.jl:238-245
function range_start_step_length(a, step, len::Integer)
    stop = _range_wrapping_add(a, _range_wrapping_mul(step, len - oneunit(len)))
    if stop isa Signed
        # overflow in recomputing length from stop is okay
        return StepRange{typeof(stop),typeof(step)}(convert(typeof(stop), a), step, stop)
    end
    return StepRangeLen{typeof(stop),typeof(a),typeof(step)}(a, step, len)
end

#@ base/range.jl:247-247
range_start_step_stop(start, step, stop) = start:step:stop

#@ base/range.jl:249-276
function range_error(start, step, stop, length)
    hasstart  = start !== nothing
    hasstep   = step  !== nothing
    hasstop   = stop  !== nothing
    haslength = start !== nothing

    hint = if hasstart && hasstep && hasstop && haslength
        "Try specifying only three arguments"
    elseif !hasstop && !haslength
        "At least one of `length` or `stop` must be specified."
    elseif !hasstep && !haslength
        "At least one of `length` or `step` must be specified."
    elseif !hasstart && !hasstop
        "At least one of `start` or `stop` must be specified."
    else
        "Try specifying more arguments."
    end

    msg = """
    Cannot construct range from arguments:
    start = $start
    step = $step
    stop = $stop
    length = $length
    $hint
    """
    throw(ArgumentError(msg))
end

#@ base/range.jl:291-291
RangeStepStyle(::Type{<:AbstractRange}) = RangeStepIrregular()

#@ base/range.jl:292-292
RangeStepStyle(::Type{<:AbstractRange{<:Integer}}) = RangeStepRegular()

#@ base/range.jl:294-294
convert(::Type{T}, r::AbstractRange) where {T<:AbstractRange} = r isa T ? r : T(r)::T

#@ base/range.jl:359-359
_isemptyrange(start, step, stop) = (start != stop) & ((step > zero(step)) != (stop > start))

#@ base/range.jl:398-407
function steprange_last_empty(start::Integer, step, stop)::typeof(stop)
    # empty range has a special representation where stop = start-1,
    # which simplifies arithmetic for Signed numbers
    if step > zero(step)
        last = _range_wrapping_sub(start, oneunit(step))
    else
        last = _range_wrapping_add(start, oneunit(step))
    end
    return last
end

#@ base/range.jl:408-408
steprange_last_empty(start::Bool, step, stop) = start ⊻ (step > zero(step)) # isnegative(step) ? start : !start

#@ base/range.jl:410-410
steprange_last_empty(start, step, stop) = stop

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

#@ base/range.jl:516-516
oneto(r) = OneTo(r)

#@ base/range.jl:634-635
range_start_stop_length(start, stop, len::Integer) =
    range_start_stop_length(promote(start, stop)..., len)

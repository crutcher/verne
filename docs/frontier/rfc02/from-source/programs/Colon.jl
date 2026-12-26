# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0016 is one program asking for Colon.
# which on the original calls selected range.jl:22.

# base/traits.jl:5-6
abstract type OrderStyle end
struct Ordered <: OrderStyle end

# base/traits.jl:10
OrderStyle(::Type{<:Real}) = Ordered()

# base/traits.jl:23
abstract type ArithmeticStyle end

# base/traits.jl:25
struct ArithmeticWraps <: ArithmeticStyle end      #  most significant bits can be lost

# base/traits.jl:30
ArithmeticStyle(::Type{<:Integer}) = ArithmeticWraps()

# base/range.jl:37-38
const _RangeWrappingInteger = Union{
    Int8, UInt8, Int16, UInt16, Int32, UInt32, Int64, UInt64, Int128, UInt128}

# base/range.jl:40
_range_wrapping_add(x::_RangeWrappingInteger, y::_RangeWrappingInteger) = x +% y

# base/range.jl:42
_range_wrapping_sub(x::_RangeWrappingInteger, y::_RangeWrappingInteger) = x -% y

# base/number.jl:22
isinteger(x::Integer) = true

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# base/number.jl:430
oneunit(x::T) where {T} = T(one(x))

# base/range.jl:345-356
struct StepRange{T,S} <: OrdinalRange{T,S}
    start::T
    step::S
    stop::T

    function StepRange{T,S}(start, step, stop) where {T,S}
        start = convert(T, start)
        step = convert(S, step)
        stop = convert(T, stop)
        return new(start, step, steprange_last(start, step, stop))
    end
end

# base/range.jl:359
_isemptyrange(start, step, stop) = (start != stop) & ((step > zero(step)) != (stop > start))

# base/range.jl:362-407
function steprange_last(start, step, stop)::typeof(stop)
    if isa(start, AbstractFloat) || isa(step, AbstractFloat)
        throw(ArgumentError("StepRange should not be used with floating point"))
    end
    if isa(start, Integer) && !isinteger(start + step)
        throw(ArgumentError("StepRange{<:Integer} cannot have non-integer step"))
    end
    z = zero(step)
    step == z && throw(ArgumentError("step cannot be zero"))

    if stop == start
        last = stop
    else
        if _isemptyrange(start, step, stop)
            last = steprange_last_empty(start, step, stop)
        else
            # Compute absolute value of difference between `start` and `stop`
            # (to simplify handling both signed and unsigned T and checking for signed overflow):
            absdiff, absstep = stop > start ? (_range_wrapping_sub(stop, start), step) :
                                                (_range_wrapping_sub(start, stop), -step)

            # Compute remainder as a non-negative number:
            if absdiff isa Signed && absdiff < zero(absdiff)
                # unlikely, but handle the signed overflow case with unsigned rem
                overflow_case(absdiff, absstep) = (@noinline; convert(typeof(absdiff), unsigned(absdiff) % absstep))
                remain = overflow_case(absdiff, absstep)
            else
                remain = convert(typeof(absdiff), absdiff % absstep)
            end
            # Move `stop` closer to `start` if there is a remainder:
            last = stop > start ? stop - remain : stop + remain
        end
    end
    return last
end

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

# base/range.jl:413
StepRange(start::T, step::S, stop::T) where {T,S} = StepRange{T,S}(start, step, stop)

# base/range.jl:24
_colon(::Ordered, ::Any, start::T, step, stop::T) where {T} = StepRange(start, step, stop)

# base/range.jl:22-23
(:)(start::T, step::T, stop::T) where {T<:Real} =
    _colon(OrderStyle(T), ArithmeticStyle(T), start, step, stop)

# Calls
v0 = (:)(1, 2, 6)
println((v0.start, v0.step, v0.stop))
v1 = (:)(1, 1, 0)
println((v1.start, v1.step, v1.stop))
v2 = (:)(-2, 2, 2)
println((v2.start, v2.step, v2.stop))
v3 = (:)(3, -1, 1)
println((v3.start, v3.step, v3.stop))
v4 = (:)(7, 2, 7)
println((v4.start, v4.step, v4.stop))

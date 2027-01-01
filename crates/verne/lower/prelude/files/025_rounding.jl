# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/rounding.jl:48-48
struct RoundingMode{T} end

#@ base/rounding.jl:56-56
const RoundNearest = RoundingMode{:Nearest}()

#@ base/rounding.jl:63-63
const RoundToZero = RoundingMode{:ToZero}()

#@ base/rounding.jl:70-70
const RoundUp = RoundingMode{:Up}()

#@ base/rounding.jl:77-77
const RoundDown = RoundingMode{:Down}()

#@ base/rounding.jl:94-94
const RoundFromZero = RoundingMode{:FromZero}()

#@ base/rounding.jl:102-102
const RoundNearestTiesAway = RoundingMode{:NearestTiesAway}()

#@ base/rounding.jl:110-110
const RoundNearestTiesUp = RoundingMode{:NearestTiesUp}()

#@ base/rounding.jl:115-115
rounds_to_nearest(::RoundingMode) = false

#@ base/rounding.jl:116-116
rounds_to_nearest(::RoundingMode{:Nearest}) = true

#@ base/rounding.jl:117-117
rounds_to_nearest(::RoundingMode{:NearestTiesUp}) = true

#@ base/rounding.jl:118-118
rounds_to_nearest(::RoundingMode{:NearestTiesAway}) = true

#@ base/rounding.jl:119-119
rounds_away_from_zero(::RoundingMode{:Up},   sign_bit::Bool) = !sign_bit

#@ base/rounding.jl:120-120
rounds_away_from_zero(::RoundingMode{:Down}, sign_bit::Bool) = sign_bit

#@ base/rounding.jl:121-121
rounds_away_from_zero(::RoundingMode{:FromZero}, ::Bool) = true

#@ base/rounding.jl:122-122
rounds_away_from_zero(::RoundingMode{:ToZero},   ::Bool) = false

#@ base/rounding.jl:123-123
tie_breaker_is_to_even(::RoundingMode{:Nearest}) = true

#@ base/rounding.jl:124-124
tie_breaker_is_to_even(::RoundingMode{:NearestTiesUp}) = false

#@ base/rounding.jl:125-125
tie_breaker_is_to_even(::RoundingMode{:NearestTiesAway}) = false

#@ base/rounding.jl:126-126
tie_breaker_rounds_away_from_zero(::RoundingMode{:NearestTiesUp}, sign_bit::Bool) = !sign_bit

#@ base/rounding.jl:127-127
tie_breaker_rounds_away_from_zero(::RoundingMode{:NearestTiesAway},       ::Bool) = true

#@ base/rounding.jl:129-129
rounds_to_nearest(t::Tuple{Any,Bool}) = rounds_to_nearest(first(t))

#@ base/rounding.jl:130-130
rounds_away_from_zero(t::Tuple{Any,Bool}) = rounds_away_from_zero(t...)

#@ base/rounding.jl:131-131
tie_breaker_is_to_even(t::Tuple{Any,Bool}) = tie_breaker_is_to_even(first(t))

#@ base/rounding.jl:132-132
tie_breaker_rounds_away_from_zero(t::Tuple{Any,Bool}) = tie_breaker_rounds_away_from_zero(t...)

#@ base/rounding.jl:134-134
struct FinalBit end

#@ base/rounding.jl:135-135
struct RoundBit end

#@ base/rounding.jl:136-136
struct StickyBit end

#@ base/rounding.jl:138-168
function correct_rounding_requires_increment(x, rounding_mode, sign_bit::Bool)
    r = (rounding_mode, sign_bit)
    f = let y = x
        (z::Union{FinalBit,RoundBit,StickyBit}) -> y(z)::Bool
    end
    if rounds_to_nearest(r)
        if f(RoundBit())
            if f(StickyBit())
                true
            else
                if tie_breaker_is_to_even(r)
                    f(FinalBit())
                else
                    tie_breaker_rounds_away_from_zero(r)::Bool
                end
            end
        else
            false
        end
    else
        if rounds_away_from_zero(r)
            if f(RoundBit())
                true
            else
                f(StickyBit())
            end
        else
            false
        end
    end::Bool
end

#@ base/rounding.jl:170-170
to_fenv(::RoundingMode{:Nearest}) = JL_FE_TONEAREST

#@ base/rounding.jl:171-171
to_fenv(::RoundingMode{:ToZero}) = JL_FE_TOWARDZERO

#@ base/rounding.jl:172-172
to_fenv(::RoundingMode{:Up}) = JL_FE_UPWARD

#@ base/rounding.jl:173-173
to_fenv(::RoundingMode{:Down}) = JL_FE_DOWNWARD

#@ base/rounding.jl:175-187
function from_fenv(r::Integer)
    if r == JL_FE_TONEAREST
        return RoundNearest
    elseif r == JL_FE_DOWNWARD
        return RoundDown
    elseif r == JL_FE_UPWARD
        return RoundUp
    elseif r == JL_FE_TOWARDZERO
        return RoundToZero
    else
        throw(ArgumentError("invalid rounding mode code: $r"))
    end
end

#@ base/rounding.jl:219-219 signature
setrounding_raw(::Type{<:Union{Float32,Float64}}, i::Integer) = Core._unheld_body()

#@ base/rounding.jl:220-220 signature
rounding_raw(::Type{<:Union{Float32,Float64}}) = Core._unheld_body()

#@ base/rounding.jl:222-222
rounding(::Type{T}) where {T<:Union{Float32,Float64}} = from_fenv(rounding_raw(T))

#@ base/rounding.jl:223-223
rounding(::Type{Union{}}, slurp...) = throw(MethodError(rounding, (Union{}, slurp...)))

#@ base/rounding.jl:238-246
function setrounding(f::Function, ::Type{T}, rounding::RoundingMode) where T
    old_rounding_raw = rounding_raw(T)
    setrounding(T,rounding)
    try
        return f()
    finally
        setrounding_raw(T,old_rounding_raw)
    end
end

#@ base/rounding.jl:247-247
setrounding(f, ::Type{Union{}}, slurp...) = throw(MethodError(setrounding, (f, Union{}, slurp...)))

#@ base/rounding.jl:248-256
function setrounding_raw(f::Function, ::Type{T}, rounding) where T
    old_rounding_raw = rounding_raw(T)
    setrounding_raw(T,rounding)
    try
        return f()
    finally
        setrounding_raw(T,old_rounding_raw)
    end
end

#@ base/rounding.jl:269-269
_convert_rounding(::Type{T}, x::Real, r::RoundingMode{:Nearest}) where {T<:AbstractFloat} = convert(T,x)::T

#@ base/rounding.jl:270-273
function _convert_rounding(::Type{T}, x::Real, r::RoundingMode{:Down}) where T<:AbstractFloat
    y = convert(T,x)::T
    y > x ? prevfloat(y) : y
end

#@ base/rounding.jl:274-277
function _convert_rounding(::Type{T}, x::Real, r::RoundingMode{:Up}) where T<:AbstractFloat
    y = convert(T,x)::T
    y < x ? nextfloat(y) : y
end

#@ base/rounding.jl:278-285
function _convert_rounding(::Type{T}, x::Real, r::RoundingMode{:ToZero}) where T<:AbstractFloat
    y = convert(T,x)::T
    if x > 0.0
        y > x ? prevfloat(y) : y
    else
        y < x ? nextfloat(y) : y
    end
end

#@ base/rounding.jl:286-293
function _convert_rounding(::Type{T}, x::Real, r::RoundingMode{:FromZero}) where T<:AbstractFloat
    y = convert(T,x)::T
    if x < 0.0
        y > x ? prevfloat(y) : y
    else
        y < x ? nextfloat(y) : y
    end
end

#@ base/rounding.jl:313-313 signature
set_zero_subnormals(yes::Bool) = Core._unheld_body()

#@ base/rounding.jl:325-325 signature
get_zero_subnormals() = Core._unheld_body()

#@ base/rounding.jl:413-413
function round end

#@ base/rounding.jl:444-444
function trunc end

#@ base/rounding.jl:461-461
function floor end

#@ base/rounding.jl:478-478
function ceil end

#@ base/rounding.jl:485-485
trunc(::Type{T}, x) where T = round(T, x, RoundToZero)

#@ base/rounding.jl:486-486
floor(::Type{T}, x) where T = round(T, x, RoundDown)

#@ base/rounding.jl:487-487
 ceil(::Type{T}, x) where T = round(T, x, RoundUp)

#@ base/rounding.jl:488-488
round(::Type{T}, x) where T = round(T, x, RoundNearest)

#@ base/rounding.jl:490-490
round(::Type{T}, x, r::RoundingMode) where T = _round_convert(T, round(x, r), x, r)

#@ base/rounding.jl:491-491
_round_convert(::Type{T}, x_integer, x, r) where T = convert(T, x_integer)

#@ base/rounding.jl:497-497
round(x::Integer, r::RoundingMode) = x

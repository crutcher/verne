# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/twiceprecision.jl:22-26
function splitprec(::Type{F}, i::Integer) where {F<:AbstractFloat}
    hi = truncbits(F(i), cld(precision(F), 2))
    ihi = oftype(i, hi)
    hi, F(i - ihi)
end

#@ base/twiceprecision.jl:28-30
function truncmask(x::F, mask) where {F<:IEEEFloat}
    reinterpret(F, mask & reinterpret(uinttype(F), x))
end

#@ base/twiceprecision.jl:31-31
truncmask(x, mask) = x

#@ base/twiceprecision.jl:33-35
function truncbits(x::F, nb) where {F<:IEEEFloat}
    truncmask(x, typemax(uinttype(F)) << nb)
end

#@ base/twiceprecision.jl:36-36
truncbits(x, nb) = x

#@ base/twiceprecision.jl:48-51
function canonicalize2(big, little)
    h = big+little
    h, (big - h) + little
end

#@ base/twiceprecision.jl:83-86
function add12(x::T, y::T) where {T}
    x, y = ifelse(abs(y) > abs(x), (y, x), (x, y))
    canonicalize2(x, y)
end

#@ base/twiceprecision.jl:87-87
add12(x, y) = add12(promote(x, y)...)

#@ base/twiceprecision.jl:114-117
function mul12(x::T, y::T) where {T<:AbstractFloat}
    (h, l) = two_mul(x, y)
    ifelse(!isfinite(h), (h, h), (h, l))
end

#@ base/twiceprecision.jl:118-118
mul12(x::T, y::T) where {T} = (p = x * y; (p, zero(p)))

#@ base/twiceprecision.jl:119-119
mul12(x, y) = mul12(promote(x, y)...)

#@ base/twiceprecision.jl:146-154
function div12(x::T, y::T) where {T<:AbstractFloat}
    # We lose precision if any intermediate calculation results in a subnormal.
    # To prevent this from happening, standardize the values.
    xs, xe = frexp(x)
    ys, ye = frexp(y)
    r = xs / ys
    rh, rl = canonicalize2(r, -fma(r, ys, -xs)/ys)
    ifelse(iszero(r) | !isfinite(r), (r, r), (ldexp(rh, xe-ye), ldexp(rl, xe-ye)))
end

#@ base/twiceprecision.jl:155-155
div12(x::T, y::T) where {T} = (p = x / y; (p, zero(p)))

#@ base/twiceprecision.jl:156-156
div12(x, y) = div12(promote(x, y)...)

#@ base/twiceprecision.jl:196-199
struct TwicePrecision{T}
    hi::T    # most significant bits
    lo::T    # least significant bits
end

#@ base/twiceprecision.jl:201-201
TwicePrecision{T}(x::T) where {T} = TwicePrecision{T}(x, zero(T))

#@ base/twiceprecision.jl:203-203
TwicePrecision{T}(x::TwicePrecision{T}) where {T} = x

#@ base/twiceprecision.jl:205-209
function TwicePrecision{T}(x) where {T}
    xT = T(x)
    Δx = x - xT
    TwicePrecision{T}(xT, T(Δx))
end

#@ base/twiceprecision.jl:211-212
TwicePrecision{T}(i::Integer) where {T<:AbstractFloat} =
    TwicePrecision{T}(canonicalize2(splitprec(T, i)...)...)

#@ base/twiceprecision.jl:214-214
TwicePrecision(x) = TwicePrecision{typeof(x)}(x)

#@ base/twiceprecision.jl:217-220
function TwicePrecision{T}(nd::Tuple{Integer,Integer}) where {T<:Union{Float16,Float32}}
    n, d = nd
    TwicePrecision{T}(n/d)
end

#@ base/twiceprecision.jl:222-225
function TwicePrecision{T}(nd::Tuple{Any,Any}) where {T}
    n, d = nd
    TwicePrecision{T}(TwicePrecision{T}(n) / d)
end

#@ base/twiceprecision.jl:227-229
function TwicePrecision{T}(nd::Tuple{I,I}, nb::Integer) where {T,I}
    twiceprecision(TwicePrecision{T}(nd), nb)
end

#@ base/twiceprecision.jl:235-237
function TwicePrecision{T}(nd::Tuple{Integer,Integer}, nb::Integer) where T
    twiceprecision(TwicePrecision{T}(nd), nb)
end

#@ base/twiceprecision.jl:241-244
function twiceprecision(val::T, nb::Integer) where {T<:IEEEFloat}
    hi = truncbits(val, nb)
    TwicePrecision{T}(hi, val - hi)
end

#@ base/twiceprecision.jl:246-249
function twiceprecision(val::TwicePrecision{T}, nb::Integer) where {T<:IEEEFloat}
    hi = truncbits(val.hi, nb)
    TwicePrecision{T}(hi, (val.hi - hi) + val.lo)
end

#@ base/twiceprecision.jl:251-251
nbitslen(r::StepRangeLen) = nbitslen(eltype(r), length(r), r.offset)

#@ base/twiceprecision.jl:252-253
nbitslen(::Type{T}, len, offset) where {T<:IEEEFloat} =
    min(cld(precision(T), 2), nbitslen(len, offset))

#@ base/twiceprecision.jl:256-256
nbitslen(len, offset) = len < 2 ? 0 : top_set_bit(max(offset-1, len-offset) - 1) + 1

#@ base/twiceprecision.jl:258-258
eltype(::Type{TwicePrecision{T}}) where {T} = T

#@ base/twiceprecision.jl:260-261
promote_rule(::Type{TwicePrecision{R}}, ::Type{TwicePrecision{S}}) where {R,S} =
    TwicePrecision{promote_type(R,S)}

#@ base/twiceprecision.jl:262-263
promote_rule(::Type{TwicePrecision{R}}, ::Type{S}) where {R,S<:Number} =
    TwicePrecision{promote_type(R,S)}

#@ base/twiceprecision.jl:267-267
convert(::Type{TwicePrecision{T}}, x::TwicePrecision{T}) where {T} = x

#@ base/twiceprecision.jl:268-269
convert(::Type{TwicePrecision{T}}, x::TwicePrecision) where {T} =
    TwicePrecision{T}(convert(T, x.hi), convert(T, x.lo))::TwicePrecision{T}

#@ base/twiceprecision.jl:271-271
convert(::Type{T}, x::TwicePrecision) where {T<:Number} = T(x)::T

#@ base/twiceprecision.jl:272-272
convert(::Type{TwicePrecision{T}}, x::Number) where {T} = TwicePrecision{T}(x)::TwicePrecision{T}

#@ base/twiceprecision.jl:275-275
float(x::TwicePrecision) = TwicePrecision(float(x.hi), float(x.lo))

#@ base/twiceprecision.jl:277-277
big(x::TwicePrecision) = big(x.hi) + big(x.lo)

#@ base/twiceprecision.jl:279-279
-(x::TwicePrecision) = TwicePrecision(-x.hi, -x.lo)

#@ base/twiceprecision.jl:281-281
zero(x::TwicePrecision) = zero(typeof(x))

#@ base/twiceprecision.jl:282-285
function zero(::Type{TwicePrecision{T}}) where {T}
    z = zero(T)
    TwicePrecision{T}(z, z)
end

#@ base/twiceprecision.jl:289-292
function +(x::TwicePrecision, y::Number)
    s_hi, s_lo = add12(x.hi, y)
    TwicePrecision(canonicalize2(s_hi, s_lo+x.lo)...)
end

#@ base/twiceprecision.jl:293-293
+(x::Number, y::TwicePrecision) = y+x

#@ base/twiceprecision.jl:295-299
function +(x::TwicePrecision{T}, y::TwicePrecision{T}) where T
    r = x.hi + y.hi
    s = abs(x.hi) > abs(y.hi) ? (((x.hi - r) + y.hi) + y.lo) + x.lo : (((y.hi - r) + x.hi) + x.lo) + y.lo
    TwicePrecision(canonicalize2(r, s)...)
end

#@ base/twiceprecision.jl:300-300
+(x::TwicePrecision, y::TwicePrecision) = +(promote(x, y)...)

#@ base/twiceprecision.jl:302-302
-(x::TwicePrecision, y::TwicePrecision) = x + (-y)

#@ base/twiceprecision.jl:303-303
-(x::TwicePrecision, y::Number) = x + (-y)

#@ base/twiceprecision.jl:304-304
-(x::Number, y::TwicePrecision) = x + (-y)

#@ base/twiceprecision.jl:306-309
function *(x::TwicePrecision, v::Number)
    v == 0 && return TwicePrecision(x.hi*v, x.lo*v)
    x * TwicePrecision(oftype(x.hi*v, v))
end

#@ base/twiceprecision.jl:316-316
*(v::Number, x::TwicePrecision) = x*v

#@ base/twiceprecision.jl:318-322
function *(x::TwicePrecision{T}, y::TwicePrecision{T}) where {T}
    zh, zl = mul12(x.hi, y.hi)
    ret = TwicePrecision{T}(canonicalize2(zh, (x.hi * y.lo + x.lo * y.hi) + zl)...)
    ifelse(iszero(zh) | !isfinite(zh), TwicePrecision{T}(zh, zh), ret)
end

#@ base/twiceprecision.jl:323-323
*(x::TwicePrecision, y::TwicePrecision) = *(promote(x, y)...)

#@ base/twiceprecision.jl:325-327
function /(x::TwicePrecision, v::Number)
    x / TwicePrecision(oftype(x.hi/v, v))
end

#@ base/twiceprecision.jl:329-335
function /(x::TwicePrecision, y::TwicePrecision)
    hi = x.hi / y.hi
    uh, ul = mul12(hi, y.hi)
    lo = ((((x.hi - uh) - ul) + x.lo) - hi*y.lo)/y.hi
    ret = TwicePrecision(canonicalize2(hi, lo)...)
    ifelse(iszero(hi) | !isfinite(hi), TwicePrecision(hi, hi), ret)
end

#@ base/twiceprecision.jl:342-347
function steprangelen_hp(::Type{Float64}, ref::Tuple{Integer,Integer},
                         step::Tuple{Integer,Integer}, nb::Integer,
                         len::Integer, offset::Integer)
    StepRangeLen(TwicePrecision{Float64}(ref),
                 TwicePrecision{Float64}(step, nb), len, offset)
end

#@ base/twiceprecision.jl:349-353
function steprangelen_hp(::Type{T}, ref::Tuple{Integer,Integer},
                         step::Tuple{Integer,Integer}, nb::Integer,
                         len::Integer, offset::Integer) where {T<:IEEEFloat}
    StepRangeLen{T}(ref[1]/ref[2], step[1]/step[2], len, offset)
end

#@ base/twiceprecision.jl:356-356
const F_or_FF = Union{AbstractFloat, Tuple{AbstractFloat,AbstractFloat}}

#@ base/twiceprecision.jl:357-357
asF64(x::AbstractFloat) = Float64(x)

#@ base/twiceprecision.jl:358-358
asF64(x::Tuple{AbstractFloat,AbstractFloat}) = Float64(x[1]) + Float64(x[2])

#@ base/twiceprecision.jl:360-365
function steprangelen_hp(::Type{Float64}, ref::F_or_FF,
                         step::F_or_FF, nb::Integer,
                         len::Integer, offset::Integer)
    StepRangeLen(TwicePrecision{Float64}(ref...),
                 twiceprecision(TwicePrecision{Float64}(step...), nb), len, offset)
end

#@ base/twiceprecision.jl:367-371
function steprangelen_hp(::Type{T}, ref::F_or_FF,
                         step::F_or_FF, nb::Integer,
                         len::Integer, offset::Integer) where {T<:IEEEFloat}
    StepRangeLen{T}(asF64(ref), asF64(step), len, offset)
end

#@ base/twiceprecision.jl:375-377
StepRangeLen(ref::TwicePrecision{T}, step::TwicePrecision{T},
             len::Integer, offset::Integer=1) where {T} =
    StepRangeLen{T,TwicePrecision{T},TwicePrecision{T}}(ref, step, len, offset)

#@ base/twiceprecision.jl:380-392
function floatrange(::Type{T}, start_n::Integer, step_n::Integer, len::Integer, den::Integer) where T
    len = len + 0 # promote with Int
    if len < 2 || step_n == 0
        return steprangelen_hp(T, (start_n, den), (step_n, den), 0, len, oneunit(len))
    end
    # index of smallest-magnitude value
    L = typeof(len)
    imin = clamp(round(typeof(len), -start_n/step_n+1), oneunit(L), len)
    # Compute smallest-magnitude element to 2x precision
    ref_n = start_n+(imin-1)*step_n  # this shouldn't overflow, so don't check
    nb = nbitslen(T, len, imin)
    steprangelen_hp(T, (ref_n, den), (step_n, den), nb, len, imin)
end

# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/div.jl:77-77
div(a, b) = div(a, b, RoundToZero)

#@ base/div.jl:127-127
rem(x, y, ::RoundingMode{:ToZero}) = rem(x, y)

#@ base/div.jl:128-128
rem(x, y, ::RoundingMode{:Down}) = mod(x, y)

#@ base/div.jl:129-129
rem(x, y, ::RoundingMode{:Up}) = mod(x, -y)

#@ base/div.jl:130-130
rem(x, y, r::RoundingMode{:Nearest}) = x - y * div(x, y, r)

#@ base/div.jl:131-131
rem(x::Integer, y::Integer, r::RoundingMode{:Nearest}) = divrem(x, y, r)[2]

#@ base/div.jl:132-135
function rem(x::Integer, y::Integer, rnd::Union{typeof(RoundNearestTiesAway),
                                                typeof(RoundNearestTiesUp)})
    divrem(x, y, rnd)[2]
end

#@ base/div.jl:136-138
function rem(x, y, ::typeof(RoundFromZero))
    signbit(x) == signbit(y) ? rem(x, y, RoundUp) : rem(x, y, RoundDown)
end

#@ base/div.jl:139-151
function rem(x::AbstractFloat, y::AbstractFloat, rnd::Union{typeof(RoundNearestTiesAway),
                                                            typeof(RoundNearestTiesUp)})
    r = mod(x, y)
    isnan(r) && return r
    if !iszero(r)
        m, n = abs(r) < floatmax(r)/2 ? abs.((2r, y)) : abs.((r, y/2))
        m < n && return r
        m > n && return mod(x, -y)
        rnd === RoundNearestTiesAway && signbit(x) != signbit(y) &&
            abs(rem(x, y)) != abs(y)/2 && return mod(x, -y)
    end
    rnd === RoundNearestTiesUp || signbit(x) == signbit(y) ? mod(x, -y) : r
end

#@ base/div.jl:198-198
fld(a, b) = div(a, b, RoundDown)

#@ base/div.jl:245-245
cld(a, b) = div(a, b, RoundUp)

#@ base/div.jl:254-254
fld1(a, b) = cld(a, b)

#@ base/div.jl:275-275
divrem(x, y) = divrem(x, y, RoundToZero)

#@ base/div.jl:278-288
function divrem(a, b, r::RoundingMode)
    if r === RoundToZero
        # For compat. Remove in 2.0.
        (div(a, b), rem(a, b))
    elseif r === RoundDown
        # For compat. Remove in 2.0.
        (fld(a, b), mod(a, b))
    else
        (div(a, b, r), rem(a, b, r))
    end
end

#@ base/div.jl:292-308
function divrem(a::Integer, b::Integer, r::Union{typeof(RoundUp),
                                                typeof(RoundDown),
                                                typeof(RoundToZero)})
    if r === RoundToZero
        # For compat. Remove in 2.0.
        d = div(a, b)
        (d, a - d * b)
    elseif r === RoundDown
        # For compat. Remove in 2.0.
        d = fld(a, b)
        (d, a - d * b)
    elseif r === RoundUp
        # For compat. Remove in 2.0.
        d = div(a, b, r)
        (d, a - d * b)
    end
end

#@ base/div.jl:314-327
function divrem(a::T, b::T, r::Union{typeof(RoundUp),
                                     typeof(RoundDown),
                                     typeof(RoundToZero)}) where T<:BitSigned
    if r === RoundToZero
        d = div(a, b)
        (d, a - d * b)
    elseif r === RoundDown
        d = fld(a, b)
        (d, a -% d *% b)
    elseif r === RoundUp
        d = div(a, b, r)
        (d, a -% d *% b)
    end
end

#@ base/div.jl:328-343
function divrem(x::Integer, y::Integer, rnd::typeof(RoundNearest))
    (q, r) = divrem(x, y)
    if x >= 0
        if y >= 0
            r >=        (y÷2) + (isodd(y) | iseven(q)) ? (q+true, r-y) : (q, r)
        else
            r >=       -(y÷2) + (isodd(y) | iseven(q)) ? (q-true, r+y) : (q, r)
        end
    else
        if y >= 0
            r <= -signed(y÷2) - (isodd(y) | iseven(q)) ? (q-true, r+y) : (q, r)
        else
            r <=        (y÷2) - (isodd(y) | iseven(q)) ? (q+true, r-y) : (q, r)
        end
    end
end

#@ base/div.jl:344-359
function divrem(x::Integer, y::Integer, rnd:: typeof(RoundNearestTiesAway))
    (q, r) = divrem(x, y)
    if x >= 0
        if y >= 0
            r >=        (y÷2) + isodd(y) ? (q+true, r-y) : (q, r)
        else
            r >=       -(y÷2) + isodd(y) ? (q-true, r+y) : (q, r)
        end
    else
        if y >= 0
            r <= -signed(y÷2) - isodd(y) ? (q-true, r+y) : (q, r)
        else
            r <=        (y÷2) - isodd(y) ? (q+true, r-y) : (q, r)
        end
    end
end

#@ base/div.jl:360-375
function divrem(x::Integer, y::Integer, rnd::typeof(RoundNearestTiesUp))
    (q, r) = divrem(x, y)
    if x >= 0
        if y >= 0
            r >=        (y÷2) + isodd(y) ? (q+true, r-y) : (q, r)
        else
            r >=       -(y÷2) + true     ? (q-true, r+y) : (q, r)
        end
    else
        if y >= 0
            r <= -signed(y÷2) - true     ? (q-true, r+y) : (q, r)
        else
            r <=        (y÷2) - isodd(y) ? (q+true, r-y) : (q, r)
        end
    end
end

#@ base/div.jl:377-379
function divrem(x, y, ::typeof(RoundFromZero))
    signbit(x) == signbit(y) ? divrem(x, y, RoundUp) : divrem(x, y, RoundDown)
end

#@ base/div.jl:389-389
fldmod(x, y) = divrem(x, y, RoundDown)

#@ base/div.jl:393-396
function div(x::Signed, y::Unsigned, ::typeof(RoundDown))
    (q, r) = divrem(x, y)
    q - (signbit(x) & (r != 0))
end

#@ base/div.jl:397-400
function div(x::Unsigned, y::Signed, ::typeof(RoundDown))
    (q, r) = divrem(x, y)
    q - (signbit(y) & (r != 0))
end

#@ base/div.jl:402-405
function div(x::Signed, y::Unsigned, ::typeof(RoundUp))
    (q, r) = divrem(x, y)
    q + (!signbit(x) & (r != 0))
end

#@ base/div.jl:406-409
function div(x::Unsigned, y::Signed, ::typeof(RoundUp))
    (q, r) = divrem(x, y)
    q + (!signbit(y) & (r != 0))
end

#@ base/div.jl:411-415
function div(x::Integer, y::Integer, rnd::Union{typeof(RoundNearest),
                                              typeof(RoundNearestTiesAway),
                                              typeof(RoundNearestTiesUp)})
    divrem(x, y, rnd)[1]
end

#@ base/div.jl:417-419
function div(x::Integer, y::Integer, ::typeof(RoundFromZero))
    signbit(x) == signbit(y) ? div(x, y, RoundUp) : div(x, y, RoundDown)
end

#@ base/div.jl:423-423
div(a::T, b::T, ::typeof(RoundToZero)) where {T<:Union{BitSigned, BitUnsigned}} = div(a, b)

#@ base/div.jl:424-424
div(a::Bool, b::Bool, r::RoundingMode) = div(a, b)

#@ base/div.jl:426-428 made 427
div(a::Bool, b::Bool, r::RoundingMode{:Up}) = div(a, b)

#@ base/div.jl:426-428 made 427
div(a::Bool, b::Bool, r::RoundingMode{:Down}) = div(a, b)

#@ base/div.jl:426-428 made 427
div(a::Bool, b::Bool, r::RoundingMode{:ToZero}) = div(a, b)

#@ base/div.jl:426-428 made 427
div(a::Bool, b::Bool, r::RoundingMode{:FromZero}) = div(a, b)

#@ base/div.jl:429-433
function div(x::Bool, y::Bool, rnd::Union{typeof(RoundNearest),
                                        typeof(RoundNearestTiesAway),
                                        typeof(RoundNearestTiesUp)})
    div(x, y)
end

#@ base/div.jl:434-434
fld(a::T, b::T) where {T<:Union{Integer,AbstractFloat}} = div(a, b, RoundDown)

#@ base/div.jl:435-435
cld(a::T, b::T) where {T<:Union{Integer,AbstractFloat}} = div(a, b, RoundUp)

#@ base/div.jl:440-440
fld(x::Real, y::Real) = div(promote(x, y)..., RoundDown)

#@ base/div.jl:441-441
cld(x::Real, y::Real) = div(promote(x, y)..., RoundUp)

#@ base/div.jl:442-442
fld(x::Signed, y::Unsigned) = div(x, y, RoundDown)

#@ base/div.jl:443-443
fld(x::Unsigned, y::Signed) = div(x, y, RoundDown)

#@ base/div.jl:444-444
cld(x::Signed, y::Unsigned) = div(x, y, RoundUp)

#@ base/div.jl:445-445
cld(x::Unsigned, y::Signed) = div(x, y, RoundUp)

#@ base/div.jl:446-446
fld(x::T, y::T) where {T<:Real} = throw(MethodError(div, (x, y, RoundDown)))

#@ base/div.jl:447-447
cld(x::T, y::T) where {T<:Real} = throw(MethodError(div, (x, y, RoundUp)))

#@ base/div.jl:450-458
function div(x::Real, y::Real, r::RoundingMode)
    typeof(x) === typeof(y) && throw(MethodError(div, (x, y, r)))
    if r === RoundToZero
        # For compat. Remove in 2.0.
        div(promote(x, y)...)
    else
        div(promote(x, y)..., r)
    end
end

#@ base/div.jl:462-462
div(x::T, y::T, ::typeof(RoundDown)) where {T<:Unsigned} = div(x, y)

#@ base/div.jl:463-466
function div(x::T, y::T, ::typeof(RoundDown)) where T<:Integer
    d = div(x, y, RoundToZero)
    return d - (signbit(x ⊻ y) & (d * y != x))
end

#@ base/div.jl:470-476
function div(x::T, y::T, ::typeof(RoundDown)) where T<:BitSigned
    (iszero(y) | ((x == typemin(T)) & (y == -1))) && throw(DivideError())
    k = 8sizeof(T) - 1
    dsign = y >> k
    nsign = (x | (x +% dsign)) >> k
    return _sdiv_nocheck(x +% (dsign - nsign), y) +% (nsign ⊻ dsign)
end

#@ base/div.jl:479-482
function div(x::T, y::T, ::typeof(RoundUp)) where T<:Unsigned
    d = div(x, y, RoundToZero)
    return d + (d * y != x)
end

#@ base/div.jl:483-486
function div(x::T, y::T, ::typeof(RoundUp)) where T<:Integer
    d = div(x, y, RoundToZero)
    return d + (((x > 0) == (y > 0)) & (d * y != x))
end

#@ base/div.jl:488-492
function div(x::T, y::T, ::typeof(RoundUp)) where T<:BitSigned
    (iszero(y) | ((x == typemin(T)) & (y == -1))) && throw(DivideError())
    s = ifelse(y < 0, -(x < 0) % T, (x > 0) % T)
    return _sdiv_nocheck(x -% s, y) +% (s != 0)
end

#@ base/div.jl:494-495
_sdiv_nocheck(x::T, y::T) where {T<:BitSigned} =
    Core.sizeof(Int) == 4 && T === Int128 ? div(x, y) : sdiv_int(x, y)

#@ base/div.jl:501-501
div(x::T, y::T, r::RoundingMode) where {T<:AbstractFloat} = round(x / y - rem(x, y, r) / y)

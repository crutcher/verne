# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/range.jl:1397-1398
StepRangeLen{T,R,S,L}(r::StepRangeLen) where {T,R,S,L} =
    StepRangeLen{T,R,S,L}(convert(R, r.ref), convert(S, r.step), convert(L, r.len), convert(L, r.offset))

#@ base/range.jl:1399-1400
StepRangeLen{T}(r::StepRangeLen) where {T} =
    StepRangeLen(convert(T, r.ref), convert(T, r.step), r.len, r.offset)

#@ base/range.jl:1402-1403
promote_rule(a::Type{StepRangeLen{T,R,S,L}}, ::Type{OR}) where {T,R,S,L,OR<:AbstractRange} =
    promote_rule(a, StepRangeLen{eltype(OR), eltype(OR), eltype(OR), Int})

#@ base/range.jl:1404-1405
StepRangeLen{T,R,S,L}(r::AbstractRange) where {T,R,S,L} =
    StepRangeLen{T,R,S,L}(R(first(r)), S(step(r)), length(r))

#@ base/range.jl:1406-1407
StepRangeLen{T}(r::AbstractRange) where {T} =
    StepRangeLen(T(first(r)), T(step(r)), length(r))

#@ base/range.jl:1408-1408
StepRangeLen(r::AbstractRange) = StepRangeLen{eltype(r)}(r)

#@ base/range.jl:1410-1413
function promote_rule(a::Type{LinRange{T1,L1}}, b::Type{LinRange{T2,L2}}) where {T1,T2,L1,L2}
    L = promote_type(L1, L2)
    el_same(promote_type(T1, T2), LinRange{T1,L}, LinRange{T2,L})
end

#@ base/range.jl:1414-1414
LinRange{T,L}(r::LinRange{T,L}) where {T,L} = r

#@ base/range.jl:1415-1415
LinRange{T,L}(r::AbstractRange) where {T,L} = LinRange{T,L}(first(r), last(r), length(r))

#@ base/range.jl:1416-1416
LinRange{T}(r::AbstractRange) where {T} = LinRange{T,typeof(length(r))}(first(r), last(r), length(r))

#@ base/range.jl:1417-1417
LinRange(r::AbstractRange{T}) where {T} = LinRange{T}(r)

#@ base/range.jl:1419-1420
promote_rule(a::Type{LinRange{T,L}}, ::Type{OR}) where {T,L,OR<:OrdinalRange} =
    promote_rule(a, LinRange{eltype(OR),L})

#@ base/range.jl:1422-1423
promote_rule(::Type{LinRange{A,L}}, b::Type{StepRangeLen{T2,R2,S2,L2}}) where {A,L,T2,R2,S2,L2} =
    promote_rule(StepRangeLen{A,A,A,L}, b)

#@ base/range.jl:1427-1439
function vcat(rs::AbstractRange{T}...) where T
    n::Int = 0
    for ra in rs
        n = checked_add(n, length(ra))
    end
    a = Vector{T}(undef, n)
    i = 1
    for ra in rs, x in ra
        @inbounds a[i] = x
        i += 1
    end
    return a
end

#@ base/range.jl:1446-1454
function Array{T,1}(r::AbstractRange{T}) where {T}
    a = Vector{T}(undef, length(r))
    i = 1
    for x in r
        @inbounds a[i] = x
        i += 1
    end
    return a
end

#@ base/range.jl:1455-1455
collect(r::AbstractRange) = Array(r)

#@ base/range.jl:1457-1457
_reverse(r::OrdinalRange, ::Colon) = (:)(last(r), negate(step(r)), first(r))

#@ base/range.jl:1458-1465
function _reverse(r::StepRangeLen{T,R,<:Any,L}, ::Colon) where {T,R,L}
    # If `r` is empty, `length(r) - r.offset + 1 will be nonpositive hence
    # invalid. As `reverse(r)` is also empty, any offset would work so we keep
    # `r.offset`
    offset = isempty(r) ? r.offset : length(r)-r.offset+1
    step = negate(r.step)
    return StepRangeLen{T,R,typeof(step),L}(r.ref, step, length(r), offset)
end

#@ base/range.jl:1466-1466
_reverse(r::LinRange{T}, ::Colon) where {T} = typeof(r)(r.stop, r.start, length(r))

#@ base/range.jl:1470-1470
issorted(r::AbstractUnitRange) = true

#@ base/range.jl:1471-1471
issorted(r::AbstractRange) = length(r) <= 1 || step(r) >= zero(step(r))

#@ base/range.jl:1473-1473
sort(r::AbstractUnitRange) = r

#@ base/range.jl:1474-1474
sort!(r::AbstractUnitRange) = r

#@ base/range.jl:1476-1476
sort(r::AbstractRange) = issorted(r) ? r : reverse(r)

#@ base/range.jl:1478-1478
sortperm(r::AbstractUnitRange) = eachindex(r)

#@ base/range.jl:1479-1479
sortperm(r::AbstractRange) = issorted(r) ? (firstindex(r):1:lastindex(r)) : (lastindex(r):-1:firstindex(r))

#@ base/range.jl:1481-1486
function sum(r::AbstractRange{<:Real})
    l = length(r)
    # note that a little care is required to avoid overflow in l*(l-1)/2
    return l * first(r) + (iseven(l) ? (step(r) * (l-1)) * (l>>1)
                                     : (step(r) * l) * ((l-1)>>1))
end

#@ base/range.jl:1488-1496
function _in_range(x, r::AbstractRange)
    isempty(r) && return false
    f, l = first(r), last(r)
    # check for NaN, Inf, and large x that may overflow in the next calculation
    f <= x <= l || l <= x <= f || return false
    iszero(step(r)) && return true
    n = round(Integer, (x - f) / step(r)) + 1
    n >= 1 && n <= length(r) && r[n] == x
end

#@ base/range.jl:1497-1497
in(x::Real, r::AbstractRange{<:Real}) = _in_range(x, r)

#@ base/range.jl:1500-1500
in(x::T, r::AbstractRange{T}) where {T} = _in_range(x, r)

#@ base/range.jl:1502-1502
in(x::Integer, r::AbstractUnitRange{<:Integer}) = (first(r) <= x) & (x <= last(r))

#@ base/range.jl:1504-1507
in(x::Real, r::AbstractRange{T}) where {T<:Integer} =
    isinteger(x) && !isempty(r) &&
    (iszero(step(r)) ? x == first(r) : (x >= minimum(r) && x <= maximum(r) &&
        (mod(convert(T,x),step(r))-mod(first(r),step(r)) == 0)))

#@ base/range.jl:1508-1511
in(x::AbstractChar, r::AbstractRange{<:AbstractChar}) =
    !isempty(r) &&
    (iszero(step(r)) ? x == first(r) : (x >= minimum(r) && x <= maximum(r) &&
        (mod(Int(x) - Int(first(r)), step(r)) == 0)))

#@ base/range.jl:1540-1545
function +(r1::StepRangeLen{T,S}, r2::StepRangeLen{T,S}) where {T,S}
    len = length(r1)
    (len == length(r2) ||
     throw(DimensionMismatch("argument dimensions must match: length of r1 is $len, length of r2 is $(length(r2))")))
    StepRangeLen(first(r1)+first(r2), step(r1)+step(r2), len)
end

#@ base/range.jl:1547-1547
-(r1::StepRangeLen, r2::StepRangeLen) = +(r1, -r2)

#@ base/range.jl:1571-1571
mod(i::Integer, r::OneTo) = mod1(i, last(r))

#@ base/range.jl:1572-1572
mod(i::Integer, r::AbstractUnitRange{<:Integer}) = mod(i-first(r), length(r)) + first(r)

#@ base/range.jl:1615-1615
logrange(start::Real, stop::Real, length::Integer) = LogRange(start, stop, Int(length))

#@ base/range.jl:1668-1698
struct LogRange{T<:Real,X} <: AbstractArray{T,1}
    start::T
    stop::T
    len::Int
    extra::Tuple{X,X}
    function LogRange{T}(start::T, stop::T, len::Int) where {T<:Real}
        if T <: Integer
            # LogRange{Int}(1, 512, 4) produces InexactError: Int64(7.999999999999998)
            throw(ArgumentError("LogRange{T} does not support integer types"))
        end
        if iszero(start) || iszero(stop)
            throw(DomainError((start, stop),
                "LogRange cannot start or stop at zero"))
        elseif start < 0 || stop < 0
            # log would throw, but _log_twice64_unchecked does not
            throw(DomainError((start, stop),
                "LogRange does not accept negative numbers"))
        elseif !isfinite(start) || !isfinite(stop)
            throw(DomainError((start, stop),
                "LogRange is only defined for finite start & stop"))
        elseif len < 0
            throw(ArgumentError(LazyString(
                "LogRange(", start, ", ", stop, ", ", len, "): can't have negative length")))
        elseif len == 1 && start != stop
            throw(ArgumentError(LazyString(
                "LogRange(", start, ", ", stop, ", ", len, "): endpoints differ, while length is 1")))
        end
        ex = _logrange_extra(start, stop, len)
        new{T,typeof(ex[1])}(start, stop, len, ex)
    end
end

#@ base/range.jl:1700-1702
function LogRange{T}(start::Real, stop::Real, len::Integer) where {T}
    LogRange{T}(convert(T, start), convert(T, stop), convert(Int, len))
end

#@ base/range.jl:1703-1706
function LogRange(start::Real, stop::Real, len::Integer)
    T = float(promote_type(typeof(start), typeof(stop)))
    LogRange{T}(convert(T, start), convert(T, stop), convert(Int, len))
end

#@ base/range.jl:1708-1708
size(r::LogRange) = (r.len,)

#@ base/range.jl:1709-1709
length(r::LogRange) = r.len

#@ base/range.jl:1711-1711
first(r::LogRange) = r.start

#@ base/range.jl:1712-1712
last(r::LogRange) = r.stop

#@ base/range.jl:1714-1718
function _logrange_extra(a::Real, b::Real, len::Int)
    loga = log(1.0 * a)  # widen to at least Float64
    logb = log(1.0 * b)
    (loga/(len-1), logb/(len-1))
end

#@ base/range.jl:1719-1725
function _logrange_extra(a::Float64, b::Float64, len::Int)
    loga = _log_twice64_unchecked(a)
    logb = _log_twice64_unchecked(b)
    # The reason not to do linear interpolation on log(a)..log(b) in `getindex` is
    # that division of TwicePrecision is quite slow, so do it once on construction:
    (loga/(len-1), logb/(len-1))
end

#@ base/range.jl:1727-1737
function getindex(r::LogRange{T}, i::Int) where {T}
    @inline
    @boundscheck checkbounds(r, i)
    i == 1 && return r.start
    i == r.len && return r.stop
    # Main path uses Math.exp_impl for TwicePrecision, but is not perfectly
    # accurate, hence the special cases for endpoints above.
    logx = (r.len-i) * r.extra[1] + (i-1) * r.extra[2]
    x = _exp_allowing_twice64(logx)
    return T(x)
end

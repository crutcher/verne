# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/range.jl:1310-1325
function _findin(r::AbstractRange{<:Integer}, span::AbstractUnitRange{<:Integer})
    fspan = first(span)
    lspan = last(span)
    fr = first(r)
    lr = last(r)
    if isempty(r) || isempty(span) || max(fr, lr) < fspan || min(fr, lr) > lspan
        ifirst, ilast = 1, 0
    elseif step(r) >= 0
        ifirst = searchsortedfirst(r, fspan)
        ilast = searchsortedlast(r, lspan)
    else
        ifirst = searchsortedfirst(r, lspan, Reverse)
        ilast = searchsortedlast(r, fspan, Reverse)
    end
    r isa AbstractUnitRange ? (ifirst:ilast) : (ifirst:1:ilast)
end

#@ base/range.jl:1327-1327
issubset(r::OneTo, s::OneTo) = r.stop <= s.stop

#@ base/range.jl:1329-1330
issubset(r::AbstractUnitRange{<:Integer}, s::AbstractUnitRange{<:Integer}) =
    isempty(r) || (first(r) >= first(s) && last(r) <= last(s))

#@ base/range.jl:1334-1334
-(r::OrdinalRange) = range(-first(r), step=negate(step(r)), length=length(r))

#@ base/range.jl:1335-1336
-(r::StepRangeLen{T,R,S,L}) where {T,R,S,L} =
    StepRangeLen{T,R,S,L}(-r.ref, -r.step, r.len, r.offset)

#@ base/range.jl:1337-1340
function -(r::LinRange)
    start = -r.start
    LinRange{typeof(start)}(start, -r.stop, length(r))
end

#@ base/range.jl:1343-1343
el_same(::Type{T}, a::Type{<:AbstractArray{T,n}}, b::Type{<:AbstractArray{T,n}}) where {T,n}   = a # we assume a === b

#@ base/range.jl:1344-1344
el_same(::Type{T}, a::Type{<:AbstractArray{T,n}}, b::Type{<:AbstractArray{S,n}}) where {T,S,n} = a

#@ base/range.jl:1345-1345
el_same(::Type{T}, a::Type{<:AbstractArray{S,n}}, b::Type{<:AbstractArray{T,n}}) where {T,S,n} = b

#@ base/range.jl:1346-1346
el_same(::Type, a, b) = promote_typejoin(a, b)

#@ base/range.jl:1348-1349
promote_rule(a::Type{UnitRange{T1}}, b::Type{UnitRange{T2}}) where {T1,T2} =
    el_same(promote_type(T1, T2), a, b)

#@ base/range.jl:1350-1350
UnitRange{T}(r::UnitRange{T}) where {T<:Real} = r

#@ base/range.jl:1351-1351
UnitRange{T}(r::UnitRange) where {T<:Real} = UnitRange{T}(r.start, r.stop)

#@ base/range.jl:1353-1354
promote_rule(a::Type{OneTo{T1}}, b::Type{OneTo{T2}}) where {T1,T2} =
    el_same(promote_type(T1, T2), a, b)

#@ base/range.jl:1355-1355
OneTo{T}(r::OneTo{T}) where {T<:Integer} = r

#@ base/range.jl:1356-1356
OneTo{T}(r::OneTo) where {T<:Integer} = OneTo{T}(r.stop)

#@ base/range.jl:1358-1359
promote_rule(a::Type{OneTo{T1}}, ::Type{UR}) where {T1,UR<:AbstractUnitRange} =
    promote_rule(UnitRange{T1}, UR)

#@ base/range.jl:1361-1362
promote_rule(a::Type{UnitRange{T1}}, ::Type{UR}) where {T1,UR<:AbstractUnitRange} =
    promote_rule(a, UnitRange{eltype(UR)})

#@ base/range.jl:1363-1363
UnitRange{T}(r::AbstractUnitRange) where {T<:Real} = UnitRange{T}(first(r), last(r))

#@ base/range.jl:1364-1364
UnitRange(r::AbstractUnitRange) = UnitRange(first(r), last(r))

#@ base/range.jl:1366-1366
AbstractUnitRange{T}(r::AbstractUnitRange{T}) where {T} = r

#@ base/range.jl:1367-1367
AbstractUnitRange{T}(r::UnitRange) where {T} = UnitRange{T}(r)

#@ base/range.jl:1368-1368
AbstractUnitRange{T}(r::OneTo) where {T} = OneTo{T}(r)

#@ base/range.jl:1370-1370
OrdinalRange{T, S}(r::OrdinalRange) where {T, S} = StepRange{T, S}(r)

#@ base/range.jl:1371-1371
OrdinalRange{T, T}(r::AbstractUnitRange) where {T} = AbstractUnitRange{T}(r)

#@ base/range.jl:1373-1377
function promote_rule(::Type{StepRange{T1a,T1b}}, ::Type{StepRange{T2a,T2b}}) where {T1a,T1b,T2a,T2b}
    Tb = promote_type(T1b, T2b)
    # el_same only operates on array element type, so just promote second type parameter
    el_same(promote_type(T1a, T2a), StepRange{T1a,Tb}, StepRange{T2a,Tb})
end

#@ base/range.jl:1378-1378
StepRange{T1,T2}(r::StepRange{T1,T2}) where {T1,T2} = r

#@ base/range.jl:1379-1379
StepRange{T}(r::StepRange{T}) where {T} = r

#@ base/range.jl:1380-1380
StepRange(r::StepRange) = r

#@ base/range.jl:1382-1383
promote_rule(a::Type{StepRange{T1a,T1b}}, ::Type{UR}) where {T1a,T1b,UR<:AbstractUnitRange} =
    promote_rule(a, StepRange{eltype(UR), eltype(UR)})

#@ base/range.jl:1384-1385
StepRange{T1,T2}(r::AbstractRange) where {T1,T2} =
    StepRange{T1,T2}(convert(T1, first(r)), convert(T2, step(r)), convert(T1, last(r)))

#@ base/range.jl:1386-1386
StepRange(r::OrdinalRange{T,S}) where {T,S} = StepRange{T,S}(first(r), step(r), last(r))

#@ base/range.jl:1387-1387
StepRange{T}(r::OrdinalRange{<:Any,S}) where {T,S} = StepRange{T,S}(first(r), step(r), last(r))

#@ base/range.jl:1388-1388
(StepRange{T1,T2} where T1)(r::AbstractRange) where {T2} = StepRange{eltype(r),T2}(r)

#@ base/range.jl:1389-1389
StepRange(r::StepRangeLen) = StepRange{eltype(r)}(r)

#@ base/range.jl:1390-1390
StepRange{T}(r::StepRangeLen{<:Any,<:Any,S}) where {T,S} = StepRange{T,S}(r)

#@ base/range.jl:1392-1395
function promote_rule(::Type{StepRangeLen{T1,R1,S1,L1}},::Type{StepRangeLen{T2,R2,S2,L2}}) where {T1,T2,R1,R2,S1,S2,L1,L2}
    R, S, L = promote_type(R1, R2), promote_type(S1, S2), promote_type(L1, L2)
    el_same(promote_type(T1, T2), StepRangeLen{T1,R,S,L}, StepRangeLen{T2,R,S,L})
end

#@ base/range.jl:1396-1396
StepRangeLen{T,R,S,L}(r::StepRangeLen{T,R,S,L}) where {T,R,S,L} = r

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

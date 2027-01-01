# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractset.jl:3-3
eltype(::Type{<:AbstractSet{T}}) where {T} = @isdefined(T) ? T : Any

#@ base/abstractset.jl:4-4
sizehint!(s::AbstractSet, n) = s

#@ base/abstractset.jl:6-9
function copy!(dst::AbstractSet, src::AbstractSet)
    dst === src && return dst
    union!(empty!(dst), src)
end

#@ base/abstractset.jl:55-55
function union end

#@ base/abstractset.jl:57-57
union(s, sets...) = union!(emptymutable(s, setop_eltype(s, sets...)), s, sets...)

#@ base/abstractset.jl:58-58
union(s::AbstractSet) = copy(s)

#@ base/abstractset.jl:62-62
setop_eltype(s, itrs...) = promote_eltype(s, itrs...)

#@ base/abstractset.jl:64-64
const ∪ = union

#@ base/abstractset.jl:89-94
function union!(s::AbstractSet, sets...)
    for x in sets
        union!(s, x)
    end
    return s
end

#@ base/abstractset.jl:96-96
max_values(::Type) = typemax(Int)

#@ base/abstractset.jl:99-105
function max_values(T::Union)
    a = max_values(T.a)::Int
    b = max_values(T.b)::Int
    r, o = add_with_overflow(a, b)
    o && return typemax(Int)
    return r
end

#@ base/abstractset.jl:106-106
max_values(::Type{Bool}) = 2

#@ base/abstractset.jl:107-107
max_values(::Type{Nothing}) = 1

#@ base/abstractset.jl:109-116
function union!(s::AbstractSet{T}, itr) where T
    haslength(itr) && sizehint!(s, length(s) + Int(length(itr))::Int; shrink = false)
    for x in itr
        push!(s, x)
        eltype(itr) <: T && length(s) == max_values(T) && break
    end
    return s
end

#@ base/abstractset.jl:159-176
function intersect(s::AbstractSet, itr, itrs...)
    # heuristics to try to `intersect` with the shortest Set on the left
    if length(s)>50 && haslength(itr) && all(haslength, itrs)
        min_length, min_idx = findmin(length, itrs)
        if length(itr) > min_length
            new_itrs = setindex(itrs, itr, min_idx)
            return intersect(s, itrs[min_idx], new_itrs...)
        end
    end
    T = setop_eltype(s, itr, itrs...)
    if T == setop_eltype(s, itr)
        out = intersect(s, itr)
    else
        out = union!(emptymutable(s, T), s)
        intersect!(out, itr)
    end
    return intersect!(out, itrs...)
end

#@ base/abstractset.jl:177-177
intersect(s) = union(s)

#@ base/abstractset.jl:178-184
function intersect(s::AbstractSet, itr)
    if haslength(itr) && hasfastin(itr) && length(s) < length(itr)
        return mapfilter(in(itr), push!, s, emptymutable(s, setop_eltype(s, itr)))
    else
        return mapfilter(in(s), push!, itr, emptymutable(s, setop_eltype(s, itr)))
    end
end

#@ base/abstractset.jl:186-186
const ∩ = intersect

#@ base/abstractset.jl:196-201
function intersect!(s::AbstractSet, itrs...)
    for x in itrs
        intersect!(s, x)
    end
    return s
end

#@ base/abstractset.jl:202-202
intersect!(s::AbstractSet, s2::AbstractSet) = filter!(in(s2), s)

#@ base/abstractset.jl:203-204
intersect!(s::AbstractSet, itr) =
    intersect!(s, union!(emptymutable(s, eltype(itr)), itr))

#@ base/abstractset.jl:226-226
setdiff(s::AbstractSet, itrs...) = setdiff!(copymutable(s), itrs...)

#@ base/abstractset.jl:227-227
setdiff(s) = union(s)

#@ base/abstractset.jl:248-253
function setdiff!(s::AbstractSet, itrs...)
    for x in itrs
        setdiff!(s, x)
    end
    return s
end

#@ base/abstractset.jl:254-259
function setdiff!(s::AbstractSet, itr)
    for x in itr
        delete!(s, x)
    end
    return s
end

#@ base/abstractset.jl:282-282
symdiff(s, sets...) = symdiff!(emptymutable(s, setop_eltype(s, sets...)), s, sets...)

#@ base/abstractset.jl:283-283
symdiff(s) = symdiff!(copy(s))

#@ base/abstractset.jl:294-299
function symdiff!(s::AbstractSet, itrs...)
    for x in itrs
        symdiff!(s, x)
    end
    return s
end

#@ base/abstractset.jl:301-301
symdiff!(s::AbstractSet, itr) = symdiff!(s::AbstractSet, Set(itr))

#@ base/abstractset.jl:303-308
function symdiff!(s::AbstractSet, itr::AbstractSet)
    for x in itr
        x in s ? delete!(s, x) : push!(s, x)
    end
    return s
end

#@ base/abstractset.jl:312-312
const ⊆ = issubset

#@ base/abstractset.jl:313-313
function ⊇ end

#@ base/abstractset.jl:337-337
const FASTIN_SET_THRESHOLD = 70

#@ base/abstractset.jl:339-356
function issubset(a, b)
    if haslength(b) && (isa(a, AbstractSet) || !hasfastin(b))
        blen = length(b) # conditions above make this length computed only when needed
        # check a for too many unique elements
        if isa(a, AbstractSet) && length(a) > blen
            return false
        end
        # when `in` would be too slow and b is big enough, convert it to a Set
        # this threshold was empirically determined (cf. #26198)
        if !hasfastin(b) && blen > FASTIN_SET_THRESHOLD
            return issubset(a, Set(b))
        end
    end
    for elt in a
        elt in b || return false
    end
    return true
end

#@ base/abstractset.jl:371-371
hasfastin(::Type) = false

#@ base/abstractset.jl:373-373
hasfastin(x) = hasfastin(typeof(x))

#@ base/abstractset.jl:375-375
⊇(a, b) = b ⊆ a

#@ base/abstractset.jl:388-388
issubset(a) = Fix2(issubset, a)

#@ base/abstractset.jl:401-401
⊇(a) = Fix2(⊇, a)

#@ base/abstractset.jl:404-404
function ⊊ end

#@ base/abstractset.jl:405-405
function ⊋ end

#@ base/abstractset.jl:425-425
⊊(a::AbstractSet, b::AbstractSet) = length(a) < length(b) && a ⊆ b

#@ base/abstractset.jl:426-426
⊊(a::AbstractSet, b) = a ⊊ Set(b)

#@ base/abstractset.jl:427-427
⊊(a, b::AbstractSet) = Set(a) ⊊ b

#@ base/abstractset.jl:428-428
⊊(a, b) = Set(a) ⊊ Set(b)

#@ base/abstractset.jl:429-429
⊋(a, b) = b ⊊ a

#@ base/abstractset.jl:442-442
⊋(a) = Fix2(⊋, a)

#@ base/abstractset.jl:454-454
⊊(a) = Fix2(⊊, a)

#@ base/abstractset.jl:456-456
function ⊈ end

#@ base/abstractset.jl:457-457
function ⊉ end

#@ base/abstractset.jl:477-477
⊈(a, b) = !⊆(a, b)

#@ base/abstractset.jl:478-478
⊉(a, b) = b ⊈ a

#@ base/abstractset.jl:491-491
⊉(a) = Fix2(⊉, a)

#@ base/abstractset.jl:504-504
⊈(a) = Fix2(⊈, a)

#@ base/abstractset.jl:525-525
issetequal(a::AbstractSet, b::AbstractSet) = a == b

#@ base/abstractset.jl:526-526
issetequal(a::AbstractSet, b) = issetequal(a, Set(b))

#@ base/abstractset.jl:528-534
function issetequal(a, b::AbstractSet)
    if haslength(a)
        # check b for too many unique elements
        length(a) < length(b) && return false
    end
    return issetequal(Set(a), b)
end

#@ base/abstractset.jl:536-540
function issetequal(a, b)
    haslength(a) && return issetequal(a, Set(b))
    haslength(b) && return issetequal(b, Set(a))
    return issetequal(Set(a), Set(b))
end

#@ base/abstractset.jl:553-553
issetequal(a) = Fix2(issetequal, a)

#@ base/abstractset.jl:576-588
function isdisjoint(a, b)
    function _isdisjoint(a, b)
        hasfastin(b) && return !any(in(b), a)
        hasfastin(a) && return !any(in(a), b)
        haslength(b) && length(b) < FASTIN_SET_THRESHOLD &&
            return !any(in(b), a)
        return !any(in(Set(b)), a)
    end
    if haslength(a) && haslength(b) && length(b) < length(a)
        return _isdisjoint(b, a)
    end
    _isdisjoint(a, b)
end

#@ base/abstractset.jl:590-599
function isdisjoint(a::AbstractRange{T}, b::AbstractRange{T}) where T
    (isempty(a) || isempty(b)) && return true
    fa, la = extrema(a)
    fb, lb = extrema(b)
    if (la < fb) | (lb < fa)
        return true
    else
        return _overlapping_range_isdisjoint(a, b)
    end
end

#@ base/abstractset.jl:612-612
isdisjoint(a) = Fix2(isdisjoint, a)

#@ base/abstractset.jl:614-614
_overlapping_range_isdisjoint(a::AbstractRange{T}, b::AbstractRange{T}) where T = invoke(isdisjoint, Tuple{Any,Any}, a, b)

#@ base/abstractset.jl:616-622
function _overlapping_range_isdisjoint(a::AbstractRange{T}, b::AbstractRange{T}) where T<:Integer
    if abs(step(a)) == abs(step(b))
        return mod(minimum(a), step(a)) != mod(minimum(b), step(a))
    else
        return invoke(isdisjoint, Tuple{Any,Any}, a, b)
    end
end

#@ base/abstractset.jl:626-626
==(a::AbstractSet, b::AbstractSet) = length(a) == length(b) && a ⊆ b

#@ base/abstractset.jl:629-629
<( a::AbstractSet, b::AbstractSet) = a ⊊ b

#@ base/abstractset.jl:630-630
<=(a::AbstractSet, b::AbstractSet) = a ⊆ b

#@ base/abstractset.jl:634-634
filter(pred, s::AbstractSet) = mapfilter(pred, push!, s, emptymutable(s))

#@ base/abstractset.jl:637-637
unsafe_filter!(pred, s::AbstractSet) = mapfilter(!pred, delete!, s, s)

#@ base/abstractset.jl:640-645
function mapfilter(pred, f, itr, res)
    for x in itr
        pred(x) && f(res, x)
    end
    res
end

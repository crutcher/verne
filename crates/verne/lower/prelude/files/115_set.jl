# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/set.jl:39-43
struct Set{T} <: AbstractSet{T}
    dict::Dict{T,Nothing}

    global _Set(dict::Dict{T,Nothing}) where {T} = new{T}(dict)
end

#@ base/set.jl:45-45
Set{T}() where {T} = _Set(Dict{T,Nothing}())

#@ base/set.jl:46-46
Set{T}(s::Set{T}) where {T} = _Set(Dict{T,Nothing}(s.dict))

#@ base/set.jl:47-47
Set{T}(itr) where {T} = union!(Set{T}(), itr)

#@ base/set.jl:48-48
Set() = Set{Any}()

#@ base/set.jl:50-56
function Set{T}(s::KeySet{T, <:Dict{T}}) where {T}
    d = s.dict
    slots = copy(d.slots)
    keys = copy(d.keys)
    vals = similar(d.vals, Nothing)
    _Set(Dict{T,Nothing}(slots, keys, vals, d.ndel, d.count, d.age, d.idxfloor, d.maxprobe, d.popcursor))
end

#@ base/set.jl:58-58
Set(itr) = _Set(itr, IteratorEltype(itr))

#@ base/set.jl:59-59
_Set(itr, ::HasEltype) = Set{eltype(itr)}(itr)

#@ base/set.jl:61-65
function _Set(itr, ::EltypeUnknown)
    T = @default_eltype(itr)
    (isconcretetype(T) || T === Union{}) || return grow_to!(Set{T}(), itr)
    return Set{T}(itr)
end

#@ base/set.jl:67-67
empty(s::AbstractSet{T}, ::Type{U}=T) where {T,U} = emptymutable(s, U)

#@ base/set.jl:71-71
emptymutable(s::AbstractSet{T}, ::Type{U}=T) where {T,U} = Set{U}()

#@ base/set.jl:73-73
_similar_for(c::AbstractSet, ::Type{T}, itr, isz, len) where {T} = empty(c, T)

#@ base/set.jl:90-90
isempty(s::Set) = isempty(s.dict)

#@ base/set.jl:91-91
length(s::Set)  = length(s.dict)

#@ base/set.jl:92-92
in(x, s::Set) = haskey(s.dict, x)

#@ base/set.jl:125-127
function in!(x, s::AbstractSet)
    x ∈ s ? true : (push!(s, x); false)
end

#@ base/set.jl:129-135
function in!(x, s::Set)
    xT = convert(eltype(s), x)
    idx, sh = ht_keyindex2_shorthash!(s.dict, xT)
    idx > 0 && return true
    _setindex!(s.dict, nothing, xT, -idx, sh)
    return false
end

#@ base/set.jl:137-137
push!(s::Set, x) = (s.dict[x] = nothing; s)

#@ base/set.jl:139-149
function pop!(s::Set, x, default)
    dict = s.dict
    index = ht_keyindex(dict, x)
    if index > 0
        @inbounds key = dict.keys[index]
        _delete!(dict, index)
        return key
    else
        return default
    end
end

#@ base/set.jl:151-157
function pop!(s::Set, x)
    index = ht_keyindex(s.dict, x)
    index < 1 && throw(KeyError(x))
    result = @inbounds s.dict.keys[index]
    _delete!(s.dict, index)
    result
end

#@ base/set.jl:159-162
function pop!(s::Set)
    isempty(s) && throw(ArgumentError("set must be non-empty"))
    return pop!(s.dict)[1]
end

#@ base/set.jl:164-164
delete!(s::Set, x) = (delete!(s.dict, x); s)

#@ base/set.jl:166-166
copy(s::Set) = copymutable(s)

#@ base/set.jl:168-168
copymutable(s::Set{T}) where {T} = Set{T}(s)

#@ base/set.jl:170-170
copymutable(s::AbstractSet{T}) where {T} = Set{T}(s)

#@ base/set.jl:172-172
sizehint!(s::Set, newsz::Integer; shrink::Bool=true) = (sizehint!(s.dict, newsz; shrink); s)

#@ base/set.jl:173-173
empty!(s::Set) = (empty!(s.dict); s)

#@ base/set.jl:174-174
rehash!(s::Set) = (rehash!(s.dict); s)

#@ base/set.jl:176-176
iterate(s::Set, i...)       = iterate(KeySet(s.dict), i...)

#@ base/set.jl:187-198
function setdiff!(s::Set, t::Set)
    if 2 * length(s) < length(t)
        for x in s
            x in t && delete!(s, x)
        end
    else
        for x in t
            delete!(s, x)
        end
    end
    return s
end

#@ base/set.jl:224-241
function unique(itr)
    if isa(IteratorEltype(itr), HasEltype)
        T = eltype(itr)
        out = Vector{T}()
        seen = Set{T}()
        for x in itr
            !in!(x, seen) && push!(out, x)
        end
        return out
    end
    T = @default_eltype(itr)
    y = iterate(itr)
    y === nothing && return T[]
    x, i = y
    S = typeof(x)
    R = isconcretetype(T) ? T : S
    return _unique_from(itr, R[x], Set{R}((x,)), i)
end

#@ base/set.jl:243-243
_unique_from(itr, out, seen, i) = unique_from(itr, out, seen, i)

#@ base/set.jl:244-260
@inline function unique_from(itr, out::Vector{T}, seen, i) where T
    while true
        y = iterate(itr, i)
        y === nothing && break
        x, i = y
        S = typeof(x)
        if !(S === T || S <: T)
            R = promote_typejoin(S, T)
            seenR = convert(Set{R}, seen)
            outR = convert(Vector{R}, out)
            !in!(x, seenR) && push!(outR, x)
            return _unique_from(itr, outR, seenR, i)
        end
        !in!(x, seen) && push!(out, x)
    end
    return out
end

#@ base/set.jl:262-262
unique(r::AbstractRange) = allunique(r) ? r : oftype(r, r[begin]:r[begin])

#@ base/set.jl:301-321
function unique(f, C; seen::Union{Nothing,Set}=nothing)
    out = Vector{eltype(C)}()
    if seen !== nothing
        for x in C
            !in!(f(x), seen) && push!(out, x)
        end
        return out
    end

    s = iterate(C)
    if s === nothing
        return out
    end
    (x, i) = s
    y = f(x)
    seen = Set{typeof(y)}()
    push!(seen, y)
    push!(out, x)

    return _unique!(f, out, C, seen, i)
end

#@ base/set.jl:323-342
function _unique!(f, out::AbstractVector, C, seen::Set, i)
    s = iterate(C, i)
    while s !== nothing
        (x, i) = s
        y = f(x)
        if y ∉ seen
            push!(out, x)
            if y isa eltype(seen)
                push!(seen, y)
            else
                seen2 = convert(Set{promote_typejoin(eltype(seen), typeof(y))}, seen)
                push!(seen2, y)
                return _unique!(f, out, C, seen2, i)
            end
        end
        s = iterate(C, i)
    end

    return out
end

#@ base/set.jl:373-386
function unique!(f, A::AbstractVector; seen::Union{Nothing,Set}=nothing)
    if length(A) <= 1
        return A
    end

    i = firstindex(A)::Int
    x = @inbounds A[i]
    y = f(x)
    if seen === nothing
        seen = Set{typeof(y)}()
    end
    push!(seen, y)
    return _unique!(f, A, seen, i, i+1)
end

#@ base/set.jl:388-406
function _unique!(f, A::AbstractVector, seen::Set, current::Integer, i::Integer)
    while i <= lastindex(A)
        x = @inbounds A[i]
        y = f(x)
        if y ∉ seen
            current += 1
            @inbounds A[current] = x
            if y isa eltype(seen)
                push!(seen, y)
            else
                seen2 = convert(Set{promote_typejoin(eltype(seen), typeof(y))}, seen)
                push!(seen2, y)
                return _unique!(f, A, seen2, current, i+1)
            end
        end
        i += 1
    end
    return resize!(A, current - firstindex(A)::Int + 1)::typeof(A)
end

#@ base/set.jl:411-411
_unique!(A::AbstractVector) = unique!(identity, A::AbstractVector)

#@ base/set.jl:417-434
function _groupedunique!(A::AbstractVector)
    isempty(A) && return A
    idxs = eachindex(A)
    y = first(A)
    # We always keep the first element
    T = NTuple{2,Any} # just to eliminate `iterate(idxs)::Nothing` candidate
    it = iterate(idxs, (iterate(idxs)::T)[2])
    count = 1
    for x in Iterators.drop(A, 1)
        if !isequal(x, y)
            it = it::T
            y = A[it[1]] = x
            count += 1
            it = iterate(idxs, it[2])
        end
    end
    resize!(A, count)::typeof(A)
end

#@ base/set.jl:470-478
function unique!(itr)
    if isa(itr, AbstractVector)
        if OrderStyle(eltype(itr)) === Ordered()
            (issorted(itr) || issorted(itr, rev=true)) && return _groupedunique!(itr)
        end
    end
    isempty(itr) && return itr
    return _unique!(itr)
end

#@ base/set.jl:515-521
function allunique(C)
    if haslength(C)
        length(C) < 2 && return true
        length(C) < 32 && return _indexed_allunique(collect(C))
    end
    return _hashed_allunique(C)
end

#@ base/set.jl:523-523
allunique(f, xs) = allunique(Generator(f, xs))

#@ base/set.jl:525-542
function _hashed_allunique(C)
    seen = Set{@default_eltype(C)}()
    x = iterate(C)
    if haslength(C) && length(C) > 1000
        for _ in OneTo(1000)
            v, s = something(x)
            in!(v, seen) && return false
            x = iterate(C, s)
        end
        sizehint!(seen, length(C))
    end
    while x !== nothing
        v, s = x
        in!(v, seen) && return false
        x = iterate(C, s)
    end
    return true
end

#@ base/set.jl:546-546
allunique(r::AbstractRange) = !iszero(step(r)) || length(r) <= 1

#@ base/set.jl:549-551
function allunique(s::AbstractString)
    ncodeunits(s) < 32 ? _indexed_allunique(s) : _hashed_allunique(s)
end

#@ base/set.jl:579-592
function _indexed_allunique(A)
    length(A) < 2 && return true
    iter = eachindex(A)
    I = iterate(iter)
    while I !== nothing
        i, s = I
        a = A[i]
        for j in Iterators.rest(iter, s)
            isequal(a, @inbounds A[j]) && return false
        end
        I = iterate(iter, s)
    end
    return true
end

#@ base/set.jl:594-600
function allunique(t::Tuple)
    length(t) < 32 || return _hashed_allunique(t)
    a = afoldl(true, tail(t)...) do b, x
        b & !isequal(first(t), x)
    end
    return a && allunique(tail(t))
end

#@ base/set.jl:601-601
allunique(t::Tuple{}) = true

#@ base/set.jl:603-607
function allunique(f::F, t::Tuple) where {F}
    length(t) < 2 && return true
    length(t) < 32 || return _hashed_allunique(Generator(f, t))
    return allunique(map(f, t))
end

#@ base/set.jl:648-656
function allequal(itr)
    if haslength(itr)
        length(itr) <= 1 && return true
    end
    pl = Iterators.peel(itr)
    isnothing(pl) && return true
    a, rest = pl
    return all(isequal(a), rest)
end

#@ base/set.jl:660-660
allequal(r::AbstractRange) = iszero(step(r)) || length(r) <= 1

#@ base/set.jl:662-662
allequal(f, xs) = allequal(Generator(f, xs))

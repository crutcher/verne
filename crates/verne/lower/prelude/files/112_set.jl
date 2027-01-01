# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/set.jl:125-127
function in!(x, s::AbstractSet)
    x ∈ s ? true : (push!(s, x); false)
end

#@ base/set.jl:170-170
copymutable(s::AbstractSet{T}) where {T} = Set{T}(s)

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

#@ base/set.jl:664-670
function _allequal_loop(f, xs::Tuple)
    val = f(xs[1])
    for i in 2:length(xs)
        isequal(val, f(xs[i])) || return false
    end
    return true
end

#@ base/set.jl:672-690
function allequal(f, xs::Tuple)
    if @generated
        n = fieldcount(xs)
        if n <= 32
            n <= 1 && return true
            checks = Expr[:(isequal(val, f(getfield(xs, $i)))) for i in 2:n]
            expr = foldr((a, b) -> :($a && $b), checks)
            return quote
                val = f(getfield(xs, 1))
                $expr
            end
        else
            return :(return _allequal_loop(f, xs))
        end
    else
        length(xs) <= 1 && return true
        return _allequal_loop(f, xs)
    end
end

#@ base/set.jl:692-692
allequal(f, ::Tuple{}) = true

#@ base/set.jl:693-693
allequal(xs::Tuple) = allequal(identity, xs)

#@ base/set.jl:697-697
const hashs_seed = UInt === UInt64 ? 0x852ada37cfe8e0ce : 0xcfe8e0ce

#@ base/set.jl:698-704
function hash(s::AbstractSet, h::UInt)
    hv = hashs_seed
    for x in s
        hv ⊻= hash(x)
    end
    hash(hv, h)
end

#@ base/set.jl:706-706
convert(::Type{T}, s::T) where {T<:AbstractSet} = s

#@ base/set.jl:707-707
convert(::Type{T}, s::AbstractSet) where {T<:AbstractSet} = T(s)::T

#@ base/set.jl:712-715
function check_count(count::Integer)
    count < 0 && throw(DomainError(count, "`count` must not be negative (got $count)"))
    return min(count, typemax(Int)) % Int
end

#@ base/set.jl:718-718
_copy_oftype(x, ::Type{T}) where {T} = copyto!(similar(x, T), x)

#@ base/set.jl:720-720
_copy_oftype(x::AbstractDict, ::Type{Pair{K,V}}) where {K,V} = merge!(empty(x, K, V), x)

#@ base/set.jl:721-721
_copy_oftype(x::AbstractSet, ::Type{T}) where {T} = union!(empty(x, T), x)

#@ base/set.jl:723-723
_copy_oftype(x::AbstractArray{T}, ::Type{T}) where {T} = copy(x)

#@ base/set.jl:724-724
_copy_oftype(x::AbstractDict{K,V}, ::Type{Pair{K,V}}) where {K,V} = copy(x)

#@ base/set.jl:725-725
_copy_oftype(x::AbstractSet{T}, ::Type{T}) where {T} = copy(x)

#@ base/set.jl:727-727
_similar_or_copy(x::Any) = similar(x)

#@ base/set.jl:728-728
_similar_or_copy(x::Any, ::Type{T}) where {T} = similar(x, T)

#@ base/set.jl:730-730
_similar_or_copy(x::Union{AbstractDict,AbstractSet}) = copy(x)

#@ base/set.jl:731-731
_similar_or_copy(x::Union{AbstractDict,AbstractSet}, ::Type{T}) where {T} = _copy_oftype(x, T)

#@ base/set.jl:762-763
replace!(A, old_new::Pair...; count::Integer=typemax(Int)) =
    replace_pairs!(A, A, check_count(count), old_new)

#@ base/set.jl:804-805
replace!(new::Callable, A; count::Integer=typemax(Int)) =
    _replace!(new, A, A, check_count(count))

#@ base/set.jl:842-851
function replace(A, old_new::Pair...; count::Union{Integer,Nothing}=nothing)
    V = promote_valuetype(old_new...)
    if count isa Nothing
        T = promote_type(subtract_singletontype(eltype(A), old_new...), V)
        replace_pairs!(_similar_or_copy(A, T), A, typemax(Int), old_new)
    else
        U = promote_type(eltype(A), V)
        replace_pairs!(_similar_or_copy(A, U), A, check_count(count), old_new)
    end
end

#@ base/set.jl:853-853
promote_valuetype(x::Pair{K, V}) where {K, V} = V

#@ base/set.jl:854-855
promote_valuetype(x::Pair{K, V}, y::Pair...) where {K, V} =
    promote_type(V, promote_valuetype(y...))

#@ base/set.jl:858-864
function subtract_singletontype(::Type{T}, x::Pair{K}) where {T, K}
    if issingletontype(K)
        typesplit(T, K)
    else
        T
    end
end

#@ base/set.jl:865-866
subtract_singletontype(::Type{T}, x::Pair{K}, y::Pair...) where {T, K} =
    subtract_singletontype(subtract_singletontype(T, y...), x)

#@ base/set.jl:895-896
replace(new::Callable, A; count::Integer=typemax(Int)) =
    _replace!(new, _similar_or_copy(A), A, check_count(count))

#@ base/set.jl:899-899
replace!(a::Callable, b::Pair; count::Integer=-1) = throw(MethodError(replace!, (a, b)))

#@ base/set.jl:900-900
replace!(a::Callable, b::Pair, c::Pair; count::Integer=-1) = throw(MethodError(replace!, (a, b, c)))

#@ base/set.jl:901-901
replace(a::Callable, b::Pair; count::Integer=-1) = throw(MethodError(replace, (a, b)))

#@ base/set.jl:902-902
replace(a::Callable, b::Pair, c::Pair; count::Integer=-1) = throw(MethodError(replace, (a, b, c)))

#@ base/set.jl:906-906
askey(k, ::AbstractDict) = k.first

#@ base/set.jl:907-907
askey(k, ::AbstractSet) = k

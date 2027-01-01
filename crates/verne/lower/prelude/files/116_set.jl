# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/set.jl:695-695
filter!(f, s::Set) = unsafe_filter!(f, s)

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

#@ base/set.jl:765-773
function replace_pairs!(res, A, count::Int, old_new::Tuple{Vararg{Pair}})
    @inline function new(x)
        for o_n in old_new
            isequal(first(o_n), x) && return last(o_n)
        end
        return x # no replace
    end
    _replace!(new, res, A, count)
end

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

#@ base/set.jl:909-932
function _replace!(new::Callable, res::Union{AbstractDict,AbstractSet},
                   A::Union{AbstractDict,AbstractSet}, count::Int)
    @assert (res isa AbstractDict && A isa AbstractDict ||
             res isa AbstractSet && A isa AbstractSet) "type mismatch"
    count == 0 && return res
    c = 0
    # collect replacements first: A may be res, and a new value may equal a later old one
    repl = Pair{eltype(A),eltype(res)}[]
    for x in A
        y = new(x)
        if x !== y
            push!(repl, x => y)
            c += 1
            c == count && break
        end
    end
    for oldnew in repl
        pop!(res, askey(first(oldnew), res))
    end
    for oldnew in repl
        push!(res, last(oldnew))
    end
    res
end

#@ base/set.jl:936-965
function _replace!(new::Callable, res::AbstractArray, A::AbstractArray, count::Int)
    c = 0
    if count >= length(A) # simpler loop allows for SIMD
        if res === A # for optimization only
            for i in eachindex(A)
                @inbounds Ai = A[i]
                y = new(Ai)
                @inbounds A[i] = y
            end
        else
            for i in eachindex(A)
                @inbounds Ai = A[i]
                y = new(Ai)
                @inbounds res[i] = y
            end
        end
    else
        for i in eachindex(A)
            @inbounds Ai = A[i]
            if c < count
                y = new(Ai)
                @inbounds res[i] = y
                c += (Ai !== y)
            else
                @inbounds res[i] = Ai
            end
        end
    end
    res
end

#@ base/set.jl:969-999
function _replace!(new::Callable, t::Dict{K,V}, A::AbstractDict, count::Int) where {K,V}
    # we ignore A, which is supposed to be equal to the destination t,
    # as it can generally be faster to just replace inline
    count == 0 && return t
    c = 0
    news = Pair{K,V}[]
    i = skip_deleted_floor!(t)
    @inbounds while i != 0
        k1, v1 = t.keys[i], t.vals[i]
        x1 = Pair{K,V}(k1, v1)
        x2 = new(x1)
        if x1 !== x2
            k2, v2 = first(x2), last(x2)
            if isequal(k1, k2)
                t.keys[i] = k2
                t.vals[i] = v2
                t.age += 1
            else
                _delete!(t, i)
                push!(news, x2)
            end
            c += 1
            c == count && break
        end
        i = i == typemax(Int) ? 0 : skip_deleted(t, i+1)
    end
    for n in news
        push!(t, n)
    end
    t
end

#@ base/set.jl:1001-1008
function _replace!(new::Callable, t::Set{T}, ::AbstractSet, count::Int) where {T}
    _replace!(t.dict, t.dict, count) do kv
        k = first(kv)
        k2 = new(k)
        k2 === k ? kv : k2 => nothing
    end
    t
end

#@ base/set.jl:1012-1019
function _replace(f::Callable, t::Tuple, count::Int)
    if count == 0 || isempty(t)
        t
    else
        x = f(t[1])
        (x, _replace(f, tail(t), count - !==(x, t[1]))...)
    end
end

#@ base/set.jl:1021-1022
replace(f::Callable, t::Tuple; count::Integer=typemax(Int)) =
    _replace(f, t, check_count(count))

#@ base/set.jl:1024-1032
function _replace(t::Tuple, count::Int, old_new::Tuple{Vararg{Pair}})
    _replace(t, count) do x
        @inline
        for o_n in old_new
            isequal(first(o_n), x) && return last(o_n)
        end
        return x
    end
end

#@ base/set.jl:1034-1035
replace(t::Tuple, old_new::Pair...; count::Integer=typemax(Int)) =
    _replace(t, check_count(count), old_new)

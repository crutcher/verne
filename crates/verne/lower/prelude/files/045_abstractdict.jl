# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractdict.jl:11-13
struct KeyError <: Exception
    key
end

#@ base/abstractdict.jl:15-15
KeyTypeError(K, key) = TypeError(:var"dict key", K, key)

#@ base/abstractdict.jl:19-19
struct SecretTableToken end

#@ base/abstractdict.jl:20-20
const secret_table_token = SecretTableToken()

#@ base/abstractdict.jl:22-22
haskey(d::AbstractDict, k) = in(k, keys(d))

#@ base/abstractdict.jl:24-30
function in(p::Pair, a::AbstractDict, valcmp=(==))
    v = get(a, p.first, secret_table_token)
    if v !== secret_table_token
        return valcmp(v, p.second)
    end
    return false
end

#@ base/abstractdict.jl:32-36
function in(p, a::AbstractDict)
    error("""AbstractDict collections only contain Pairs;
             Either look for e.g. A=>B instead, or use the `keys` or `values`
             function if you are looking for a key or value respectively.""")
end

#@ base/abstractdict.jl:48-50
struct KeySet{K, T <: AbstractDict{K}} <: AbstractSet{K}
    dict::T
end

#@ base/abstractdict.jl:52-54
struct ValueIterator{T<:AbstractDict}
    dict::T
end

#@ base/abstractdict.jl:65-65
_tt2(::Type{Pair{A,B}}) where {A,B} = B

#@ base/abstractdict.jl:66-66
eltype(::Type{ValueIterator{D}}) where {D} = _tt2(eltype(D))

#@ base/abstractdict.jl:74-74
copy(v::KeySet) = copymutable(v)

#@ base/abstractdict.jl:76-76
in(k, v::KeySet) = get(v.dict, k, secret_table_token) !== secret_table_token

#@ base/abstractdict.jl:84-84
function keys end

#@ base/abstractdict.jl:110-110
keys(a::AbstractDict) = KeySet(a)

#@ base/abstractdict.jl:136-136
values(a::AbstractDict) = ValueIterator(a)

#@ base/abstractdict.jl:181-181
pairs(collection) = Generator(=>, keys(collection), values(collection))

#@ base/abstractdict.jl:183-183
pairs(a::AbstractDict) = a

#@ base/abstractdict.jl:197-197
empty(a::AbstractDict) = empty(a, keytype(a), valtype(a))

#@ base/abstractdict.jl:198-198
empty(a::AbstractDict, ::Type{V}) where {V} = empty(a, keytype(a), V) # Note: this is the form which makes sense for `Vector`.

#@ base/abstractdict.jl:200-200
copy(a::AbstractDict) = merge!(empty(a), a)

#@ base/abstractdict.jl:201-204
function copy!(dst::AbstractDict, src::AbstractDict)
    dst === src && return dst
    merge!(empty!(dst), src)
end

#@ base/abstractdict.jl:227-237
function merge!(d::AbstractDict, others::AbstractDict...)
    for other in others
        if haslength(d) && haslength(other)
            sizehint!(d, length(d) + length(other); shrink = false)
        end
        for (k,v) in other
            d[k] = v
        end
    end
    return d
end

#@ base/abstractdict.jl:286-288
function mergewith!(combine, d::AbstractDict, others::AbstractDict...)
    foldl(mergewith!(combine), others; init = d)
end

#@ base/abstractdict.jl:291-296
function mergewith!(combine, d1::AbstractDict, d2::AbstractDict)
    for (k, v) in d2
        d1[k] = haskey(d1, k) ? combine(d1[k], v) : v
    end
    return d1
end

#@ base/abstractdict.jl:298-298
mergewith!(combine) = (args...) -> mergewith!(combine, args...)

#@ base/abstractdict.jl:300-300
merge!(combine::Callable, args...) = mergewith!(combine, args...)

#@ base/abstractdict.jl:313-313
keytype(::Type{<:AbstractDict{K}}) where {K} = K

#@ base/abstractdict.jl:314-314
keytype(a::AbstractDict) = keytype(typeof(a))

#@ base/abstractdict.jl:327-327
valtype(::Type{<:AbstractDict{<:Any,V}}) where {V} = V

#@ base/abstractdict.jl:328-328
valtype(a::AbstractDict) = valtype(typeof(a))

#@ base/abstractdict.jl:364-365
merge(d::AbstractDict, others::AbstractDict...) =
    merge!(_typeddict(d, others...), others...)

#@ base/abstractdict.jl:407-408
mergewith(combine, d::AbstractDict, others::AbstractDict...) =
    mergewith!(combine, _typeddict(d, others...), others...)

#@ base/abstractdict.jl:409-409
mergewith(combine) = (args...) -> mergewith(combine, args...)

#@ base/abstractdict.jl:412-412
promoteK(K) = K

#@ base/abstractdict.jl:413-413
promoteV(V) = V

#@ base/abstractdict.jl:414-414
promoteK(K, d, ds...) = promoteK(promote_type(K, keytype(d)), ds...)

#@ base/abstractdict.jl:415-415
promoteV(V, d, ds...) = promoteV(promote_type(V, valtype(d)), ds...)

#@ base/abstractdict.jl:416-420
function _typeddict(d::AbstractDict, others::AbstractDict...)
    K = promoteK(keytype(d), others...)
    V = promoteV(valtype(d), others...)
    Dict{K,V}(d)
end

#@ base/abstractdict.jl:442-453
function filter!(f, d::AbstractDict)
    badkeys = Vector{keytype(d)}()
    for pair in d
        # don't delete!(d, k) here, since dictionary types
        # may not support mutation during iteration
        f(pair) || push!(badkeys, pair.first)
    end
    for k in badkeys
        delete!(d, k)
    end
    return d
end

#@ base/abstractdict.jl:455-462
function filter_in_one_pass!(f, d::AbstractDict)
    for pair in d
        if !f(pair)
            delete!(d, pair.first)
        end
    end
    return d
end

#@ base/abstractdict.jl:482-491
function filter(f, d::AbstractDict)
    # don't just do filter!(f, copy(d)): avoid making a whole copy of d
    df = empty(d)
    for pair in d
        if f(pair)
            df[pair.first] = pair.second
        end
    end
    return df
end

#@ base/abstractdict.jl:493-505
function eltype(::Type{<:AbstractDict{K,V}}) where {K,V}
    if @isdefined(K)
        if @isdefined(V)
            return Pair{K,V}
        else
            return Pair{K}
        end
    elseif @isdefined(V)
        return Pair{k,V} where k
    else
        return Pair
    end
end

#@ base/abstractdict.jl:507-519
function isequal(l::AbstractDict, r::AbstractDict)
    l === r && return true
    if isa(l,IdDict) != isa(r,IdDict)
        return false
    end
    if length(l) != length(r) return false end
    for pair in l
        if !in(pair, r, isequal)
            return false
        end
    end
    true
end

#@ base/abstractdict.jl:521-536
function ==(l::AbstractDict, r::AbstractDict)
    if isa(l,IdDict) != isa(r,IdDict)
        return false
    end
    length(l) != length(r) && return false
    anymissing = false
    for pair in l
        isin = in(pair, r)
        if ismissing(isin)
            anymissing = true
        elseif !isin
            return false
        end
    end
    return anymissing ? missing : true
end

#@ base/abstractdict.jl:539-539
sizehint!(d::AbstractDict, n) = d

#@ base/abstractdict.jl:541-541
const hasha_seed = UInt === UInt64 ? 0x6d35bb51952d5539 : 0x952d5539

#@ base/abstractdict.jl:542-548
function hash(a::AbstractDict, h::UInt)
    hv = hasha_seed
    for (k,v) in a
        hv ⊻= hash(k, hash(v))
    end
    hash(hv, h)
end

#@ base/abstractdict.jl:550-556
function getindex(t::AbstractDict{<:Any,V}, key) where V
    v = get(t, key, secret_table_token)
    if v === secret_table_token
        throw(KeyError(key))
    end
    return v::V
end

#@ base/abstractdict.jl:560-560
getindex(t::AbstractDict, k1, k2, ks...) = getindex(t, tuple(k1,k2,ks...))

#@ base/abstractdict.jl:561-561
setindex!(t::AbstractDict, v, k1, k2, ks...) = setindex!(t, v, tuple(k1,k2,ks...))

#@ base/abstractdict.jl:563-563
get!(t::AbstractDict, key, default) = get!(() -> default, t, key)

#@ base/abstractdict.jl:564-571
function get!(default::Callable, t::AbstractDict{K,V}, key) where K where V
    key = convert(K, key)
    if haskey(t, key)
        return t[key]
    else
        return t[key] = convert(V, default())
    end
end

#@ base/abstractdict.jl:573-573
push!(t::AbstractDict, p::Pair) = setindex!(t, p.second, p.first)

#@ base/abstractdict.jl:576-576
convert(::Type{T}, x::T) where {T<:AbstractDict} = x

#@ base/abstractdict.jl:578-584
function convert(::Type{T}, x::AbstractDict) where T<:AbstractDict
    h = T(x)::T
    if length(h) != length(x)
        error("key collision during dictionary conversion")
    end
    return h
end

#@ base/abstractdict.jl:587-587
_tablesz(x::T) where T <: Integer = x < 16 ? T(16) : one(T)<<(top_set_bit(x-one(T)))

#@ base/abstractdict.jl:592-592
_throw_dict_kv_error() = throw(ArgumentError("AbstractDict(kv): kv needs to be an iterator of 2-tuples or pairs"))

#@ base/abstractdict.jl:594-612
function grow_to!(dest::AbstractDict, itr)
    applicable(iterate, itr) || _throw_dict_kv_error()
    y = iterate(itr)
    y === nothing && return dest
    kv, st = y
    applicable(iterate, kv) || _throw_dict_kv_error()
    k = iterate(kv)
    k === nothing && _throw_dict_kv_error()
    k, kvst = k
    v = iterate(kv, kvst)
    v === nothing && _throw_dict_kv_error()
    v, kvst = v
    iterate(kv, kvst) === nothing || _throw_dict_kv_error()
    if !(dest isa AbstractDict{typeof(k), typeof(v)})
        dest = empty(dest, typeof(k), typeof(v))
    end
    dest[k] = v
    return grow_to!(dest, itr, st)
end

#@ base/abstractdict.jl:614-637
function grow_to!(dest::AbstractDict{K,V}, itr, st) where {K, V}
    y = iterate(itr, st)
    while y !== nothing
        kv, st = y
        applicable(iterate, kv) || _throw_dict_kv_error()
        kst = iterate(kv)
        kst === nothing && _throw_dict_kv_error()
        k, kvst = kst
        vst = iterate(kv, kvst)
        vst === nothing && _throw_dict_kv_error()
        v, kvst = vst
        iterate(kv, kvst) === nothing || _throw_dict_kv_error()
        if isa(k, K) && isa(v, V)
            dest[k] = v
        else
            new = empty(dest, promote_typejoin(K, typeof(k)), promote_typejoin(V, typeof(v)))
            merge!(new, dest)
            new[k] = v
            return grow_to!(new, itr, st)
        end
        y = iterate(itr, st)
    end
    return dest
end

#@ base/abstractdict.jl:642-642
dict_with_eltype(DT_apply, ::Type{Pair{K,V}}) where {K,V} = DT_apply(K, V)()

#@ base/abstractdict.jl:643-643
dict_with_eltype(DT_apply, ::Type) = DT_apply(Any, Any)()

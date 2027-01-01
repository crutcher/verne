# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/iddict.jl:27-50
mutable struct IdDict{K,V} <: AbstractDict{K,V}
    ht::Memory{Any}
    count::Int
    ndel::Int
    IdDict{K,V}() where {K, V} = new{K,V}(Memory{Any}(undef, 32), 0, 0)

    function IdDict{K,V}(itr) where {K, V}
        d = IdDict{K,V}()
        if IteratorSize(itr) isa Union{HasLength, HasShape}
            sizehint!(d, length(itr))
        end
        for (k,v) in itr; d[k] = v; end
        d
    end

    function IdDict{K,V}(pairs::Pair...) where {K, V}
        d = IdDict{K,V}()
        sizehint!(d, length(pairs))
        for (k,v) in pairs; d[k] = v; end
        d
    end

    IdDict{K,V}(d::IdDict{K,V}) where {K, V} = new{K,V}(copy(d.ht), d.count, d.ndel)
end

#@ base/iddict.jl:52-52
IdDict() = IdDict{Any,Any}()

#@ base/iddict.jl:53-53
IdDict(kv::Tuple{}) = IdDict()

#@ base/iddict.jl:55-55
IdDict(ps::Pair{K,V}...)           where {K,V} = IdDict{K,V}(ps)

#@ base/iddict.jl:56-56
IdDict(ps::Pair{K}...)             where {K}   = IdDict{K,Any}(ps)

#@ base/iddict.jl:57-57
IdDict(ps::(Pair{K,V} where K)...) where {V}   = IdDict{Any,V}(ps)

#@ base/iddict.jl:58-58
IdDict(ps::Pair...)                            = IdDict{Any,Any}(ps)

#@ base/iddict.jl:60-60
IdDict(kv) = dict_with_eltype((K, V) -> IdDict{K, V}, kv, eltype(kv))

#@ base/iddict.jl:62-62
empty(d::IdDict, ::Type{K}, ::Type{V}) where {K, V} = IdDict{K,V}()

#@ base/iddict.jl:64-67 signature
function rehash!(d::IdDict, newsz::Integer = length(d.ht)%UInt)
    Core._unheld_body()
end

#@ base/iddict.jl:69-77
function sizehint!(d::IdDict, newsz::Integer)
    newsz = _tablesz(newsz*2)  # *2 for keys and values in same array
    oldsz = length(d.ht)
    # grow at least 25%
    if newsz < (oldsz*5)>>2
        return d
    end
    rehash!(d, newsz)
end

#@ base/iddict.jl:79-92 signature
function setindex!(d::IdDict{K,V}, @nospecialize(val), @nospecialize(key)) where {K, V}
    Core._unheld_body()
end

#@ base/iddict.jl:94-97 signature
function get(d::IdDict{K,V}, @nospecialize(key), @nospecialize(default)) where {K, V}
    Core._unheld_body()
end

#@ base/iddict.jl:99-103 signature
function getindex(d::IdDict{K,V}, @nospecialize(key)) where {K, V}
    Core._unheld_body()
end

#@ base/iddict.jl:105-115 signature
function pop!(d::IdDict{K,V}, @nospecialize(key), @nospecialize(default)) where {K, V}
    Core._unheld_body()
end

#@ base/iddict.jl:117-121
function pop!(d::IdDict{K,V}, @nospecialize(key)) where {K, V}
    val = pop!(d, key, secret_table_token)
    val === secret_table_token && throw(KeyError(key))
    return val::V
end

#@ base/iddict.jl:123-126
function delete!(d::IdDict{K}, @nospecialize(key)) where K
    pop!(d, key, secret_table_token)
    d
end

#@ base/iddict.jl:128-137 signature
function empty!(d::IdDict)
    Core._unheld_body()
end

#@ base/iddict.jl:139-139 signature
_oidd_nextind(a, i) = Core._unheld_body()

#@ base/iddict.jl:141-145
function iterate(d::IdDict{K,V}, idx=0) where {K, V}
    idx = _oidd_nextind(d.ht, idx%UInt)
    idx == -1 && return nothing
    return (Pair{K, V}(d.ht[idx + 1]::K, d.ht[idx + 2]::V), idx + 2)
end

#@ base/iddict.jl:147-147
length(d::IdDict) = d.count

#@ base/iddict.jl:149-149
copy(d::IdDict) = typeof(d)(d)

#@ base/iddict.jl:151-160 signature
function get!(d::IdDict{K,V}, @nospecialize(key), @nospecialize(default)) where {K, V}
    Core._unheld_body()
end

#@ base/iddict.jl:162-169 signature
function get(default::Callable, d::IdDict{K,V}, @nospecialize(key)) where {K, V}
    Core._unheld_body()
end

#@ base/iddict.jl:171-183 signature
function get!(default::Callable, d::IdDict{K,V}, @nospecialize(key)) where {K, V}
    Core._unheld_body()
end

#@ base/iddict.jl:189-189
filter!(f, d::IdDict) = filter_in_one_pass!(f, d)

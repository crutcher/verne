# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/idset.jl:29-36
mutable struct IdSet{K} <: AbstractSet{K}
    list::Memory{Any}
    idxs::Union{Memory{UInt8}, Memory{UInt16}, Memory{UInt32}}
    count::Int
    max::Int # n.b. always <= length(list)
    IdSet{T}() where {T} = new(Memory{Any}(undef, 0), Memory{UInt8}(undef, 0), 0, 0)
    IdSet{T}(s::IdSet{T}) where {T} = new(copy(s.list), copy(s.idxs), s.count, s.max)
end

#@ base/idset.jl:37-37
IdSet{T}(itr) where {T} = union!(IdSet{T}(), itr)

#@ base/idset.jl:38-38
IdSet() = IdSet{Any}()

#@ base/idset.jl:40-40
copymutable(s::IdSet) = typeof(s)(s)

#@ base/idset.jl:41-41
emptymutable(s::IdSet{T}, ::Type{U}=T) where {T,U} = IdSet{U}()

#@ base/idset.jl:42-42
setop_eltype(s::IdSet, itrs...) = afoldl((T, i) -> promote_typejoin(T, eltype(i)), eltype(s), itrs...)

#@ base/idset.jl:43-43
copy(s::IdSet) = typeof(s)(s)

#@ base/idset.jl:45-45 signature
haskey(s::IdSet, @nospecialize(key)) = Core._unheld_body()

#@ base/idset.jl:46-46
isempty(s::IdSet) = s.count == 0

#@ base/idset.jl:47-47
length(s::IdSet)  = s.count

#@ base/idset.jl:48-48
in(@nospecialize(x), s::IdSet) = haskey(s, x)

#@ base/idset.jl:49-72 signature
function push!(s::IdSet{T}, @nospecialize(x)) where {T}
    Core._unheld_body()
end

#@ base/idset.jl:73-82 signature
function _pop!(s::IdSet, @nospecialize(x))
    Core._unheld_body()
end

#@ base/idset.jl:83-83
pop!(s::IdSet, @nospecialize(x)) = _pop!(s, x) == -1 ? throw(KeyError(x)) : x

#@ base/idset.jl:84-84
pop!(s::IdSet, @nospecialize(x), @nospecialize(default)) = _pop!(s, x) == -1 ? default : x

#@ base/idset.jl:85-85
delete!(s::IdSet, @nospecialize(x)) = (_pop!(s, x); s)

#@ base/idset.jl:87-99
function sizehint!(s::IdSet, newsz::Integer)
    # TODO: grow/compact list and perform rehash, if profitable?
    # TODO: shrink?
    # s.list = resize(s.list, newsz)
    # newsz = _tablesz(newsz)
    # oldsz = length(s.idxs)
    # #grow at least 25%
    # if newsz < (oldsz*5)>>2
    #     return s
    # end
    # rehash!(s, newsz)
    nothing
end

#@ base/idset.jl:101-108 signature
function _zero!(a::Memory{<:BitInteger})
    Core._unheld_body()
end

#@ base/idset.jl:110-119
function empty!(s::IdSet)
    _zero!(s.idxs)
    list = s.list
    for i = 1:s.max
        unsetindex!(list, i)
    end
    s.count = 0
    s.max = 0
    s
end

#@ base/idset.jl:121-121
filter!(f, d::IdSet) = unsafe_filter!(f, d)

#@ base/idset.jl:123-129
function iterate(s::IdSet{S}, state=0) where {S}
    while true
        state += 1
        state > s.max && return nothing
        isassigned(s.list, state) && return s.list[state]::S, state
    end
end

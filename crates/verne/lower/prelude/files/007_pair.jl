# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/pair.jl:3-3
const => = Pair

#@ base/pair.jl:40-40
eltype(p::Type{Pair{A, B}}) where {A, B} = Union{A, B}

#@ base/pair.jl:41-41
iterate(p::Pair, i=1) = i > 2 ? nothing : (getfield(p, i), i + 1)

#@ base/pair.jl:42-42
indexed_iterate(p::Pair, i::Int, state=1) = (getfield(p, i), i + 1)

#@ base/pair.jl:44-47
let seed = (UInt === UInt64) ? 0x94cb2bb20a28ce96 : 0x1f60a087
    global hash
    hash(p::Pair, h::UInt) = hash(p.second, hash(p.first, xor(seed, h)))
end

#@ base/pair.jl:49-49
==(p::Pair, q::Pair) = (p.first==q.first) & (p.second==q.second)

#@ base/pair.jl:50-50
isequal(p::Pair, q::Pair) = isequal(p.first,q.first)::Bool & isequal(p.second,q.second)::Bool

#@ base/pair.jl:52-53
isless(p::Pair, q::Pair) = ifelse(!isequal(p.first,q.first), isless(p.first,q.first),
                                                             isless(p.second,q.second))

#@ base/pair.jl:54-54
getindex(p::Pair,i::Int) = getfield(p,i)

#@ base/pair.jl:55-55
getindex(p::Pair,i::Real) = getfield(p, convert(Int, i))

#@ base/pair.jl:56-56
reverse(p::Pair{A,B}) where {A,B} = Pair{B,A}(p.second, p.first)

#@ base/pair.jl:58-58
firstindex(p::Pair) = 1

#@ base/pair.jl:59-59
lastindex(p::Pair) = 2

#@ base/pair.jl:60-60
length(p::Pair) = 2

#@ base/pair.jl:61-61
first(p::Pair) = p.first

#@ base/pair.jl:62-62
last(p::Pair) = p.second

#@ base/pair.jl:64-64
convert(::Type{Pair{A,B}}, x::Pair{A,B}) where {A,B} = x

#@ base/pair.jl:65-71
function convert(::Type{Pair{A,B}}, x::Pair) where {A,B}
    a = getfield(x, :first)
    a isa A || (a = convert(A, a))
    b = getfield(x, :second)
    b isa B || (b = convert(B, b))
    return Pair{A,B}(a, b)::Pair{A,B}
end

#@ base/pair.jl:73-74
promote_rule(::Type{Pair{A1,B1}}, ::Type{Pair{A2,B2}}) where {A1,B1,A2,B2} =
    Pair{promote_type(A1, A2), promote_type(B1, B2)}

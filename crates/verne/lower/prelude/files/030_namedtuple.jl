# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/namedtuple.jl:180-180
convert(::Type{NT}, t::Tuple) where {NT<:NamedTuple} = (@inline NT(t))::NT

#@ base/namedtuple.jl:231-231
eltype(::Type{T}) where T<:NamedTuple = nteltype(T)

#@ base/namedtuple.jl:232-232
nteltype(::Type) = Any

#@ base/namedtuple.jl:236-236
keytype(@nospecialize T::Type{<:NamedTuple}) = Symbol

#@ base/namedtuple.jl:239-239
valtype(@nospecialize T::Type{<:NamedTuple}) = eltype(T)

#@ base/namedtuple.jl:256-256
same_names(::NamedTuple...) = false

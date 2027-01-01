# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/baseext.jl:22-22
Array{T,N}(::UndefInitializer, d::Vararg{Integer,N}) where {T,N} = Array{T,N}(undef, convert(Tuple{Vararg{Int}}, d))

#@ base/baseext.jl:24-24
Array{T}(::UndefInitializer, m::Integer) where {T} = Array{T,1}(undef, Int(m))

#@ base/baseext.jl:25-25
Array{T}(::UndefInitializer, m::Integer, n::Integer) where {T} = Array{T,2}(undef, Int(m), Int(n))

#@ base/baseext.jl:26-26
Array{T}(::UndefInitializer, m::Integer, n::Integer, o::Integer) where {T} = Array{T,3}(undef, Int(m), Int(n), Int(o))

#@ base/baseext.jl:27-27
Array{T}(::UndefInitializer, d::Integer...) where {T} = Array{T}(undef, convert(Tuple{Vararg{Int}}, d))

#@ base/baseext.jl:32-32
Array{T}(::UndefInitializer, d::NTuple{N,Integer}) where {T,N} = Array{T,N}(undef, convert(Tuple{Vararg{Int}}, d))

#@ base/baseext.jl:33-33
Array{T,N}(::UndefInitializer, d::NTuple{N,Integer}) where {T,N} = Array{T,N}(undef, convert(Tuple{Vararg{Int}}, d))

#@ base/baseext.jl:39-39
Array{T,N}(::Nothing, d...) where {T,N} = fill!(Array{T,N}(undef, d...), nothing)

#@ base/baseext.jl:40-40
Array{T,N}(::Missing, d...) where {T,N} = fill!(Array{T,N}(undef, d...), missing)

#@ base/baseext.jl:42-42
Array{T}(::Nothing, d...) where {T} = fill!(Array{T}(undef, d...), nothing)

#@ base/baseext.jl:43-43
Array{T}(::Missing, d...) where {T} = fill!(Array{T}(undef, d...), missing)

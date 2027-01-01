# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/generator.jl:63-63
abstract type IteratorSize end

#@ base/generator.jl:64-64
struct SizeUnknown <: IteratorSize end

#@ base/generator.jl:65-65
struct HasLength <: IteratorSize end

#@ base/generator.jl:67-67
struct IsInfinite <: IteratorSize end

#@ base/generator.jl:95-95
IteratorSize(x) = IteratorSize(typeof(x))

#@ base/generator.jl:96-96
IteratorSize(::Type) = HasLength()  # HasLength is the default

#@ base/generator.jl:97-97
IteratorSize(::Type{Union{}}, slurp...) = throw(ArgumentError("Union{} does not have elements"))

#@ base/generator.jl:98-98
IteratorSize(::Type{Any}) = SizeUnknown()

#@ base/generator.jl:100-100
IteratorSize(::Type{<:Tuple}) = HasLength()

#@ base/generator.jl:101-101
IteratorSize(::Type{<:AbstractArray{<:Any,N}})  where {N} = HasShape{N}()

#@ base/generator.jl:104-104
haslength(iter) = IteratorSize(iter) isa Union{HasShape, HasLength}

#@ base/generator.jl:106-106
abstract type IteratorEltype end

#@ base/generator.jl:107-107
struct EltypeUnknown <: IteratorEltype end

#@ base/generator.jl:108-108
struct HasEltype <: IteratorEltype end

#@ base/generator.jl:129-129
IteratorEltype(x) = IteratorEltype(typeof(x))

#@ base/generator.jl:130-130
IteratorEltype(::Type) = HasEltype()  # HasEltype is the default

#@ base/generator.jl:131-131
IteratorEltype(::Type{Union{}}, slurp...) = throw(ArgumentError("Union{} does not have elements"))

#@ base/generator.jl:132-132
IteratorEltype(::Type{Any}) = EltypeUnknown()

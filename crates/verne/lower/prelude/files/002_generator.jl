# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/generator.jl:32-35
struct Generator{I,F}
    f::F
    iter::I
end

#@ base/generator.jl:37-37
Generator(f, I1, I2, Is...) = Generator(splat(f), zip(I1, I2, Is...))

#@ base/generator.jl:39-40
Generator(::Type{T}, iter::I) where {T,I} =
    Generator{I,has_free_typevars(T) ? typeof(T) : Core.TypeEgal{T}}(T, iter)

#@ base/generator.jl:42-42
Generator(::Type{T}, I1, I2, Is...) where {T} = Generator(splat(T), zip(I1, I2, Is...))

#@ base/generator.jl:44-50
function iterate(g::Generator, s...)
    @inline
    y = iterate(g.iter, s...)
    y === nothing && return nothing
    y = y::Tuple{Any, Any} # try to give inference some idea of what to expect about the behavior of the next line
    return (g.f(y[1]), y[2])
end

#@ base/generator.jl:52-52
length(g::Generator) = length(g.iter)

#@ base/generator.jl:53-53
size(g::Generator) = size(g.iter)

#@ base/generator.jl:54-54
axes(g::Generator) = axes(g.iter)

#@ base/generator.jl:55-55
ndims(g::Generator) = ndims(g.iter)

#@ base/generator.jl:56-56
keys(g::Generator) = keys(g.iter)

#@ base/generator.jl:57-57
last(g::Generator) = g.f(last(g.iter))

#@ base/generator.jl:58-58
isempty(g::Generator) = isempty(g.iter)

#@ base/generator.jl:59-59
isdone(g::Generator, state...) = isdone(g.iter, state...)

#@ base/generator.jl:63-63
abstract type IteratorSize end

#@ base/generator.jl:64-64
struct SizeUnknown <: IteratorSize end

#@ base/generator.jl:65-65
struct HasLength <: IteratorSize end

#@ base/generator.jl:66-66
struct HasShape{N} <: IteratorSize end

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

#@ base/generator.jl:102-102
IteratorSize(::Type{<:Generator{I}}) where {I} = (@isdefined I) ? IteratorSize(I) : SizeUnknown()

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

#@ base/generator.jl:134-134
IteratorEltype(::Type{Generator{I,T}}) where {I,T} = EltypeUnknown()

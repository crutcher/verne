# Core's memory types (#2058, layer 3d-3): `GenericMemory`, `GenericMemoryRef` and the aliases that fix
# `isatomic` and `Core.CPU`, as values, applied, compared, and dispatched on.
println(Memory{Int})
println(AtomicMemory{Float64})
println(MemoryRef{Int})
println(AtomicMemoryRef{Int})
println(Memory)
println(GenericMemory)
println(Core.GenericMemoryRef)
println(typeof(Memory))
println(typeof(Memory{Int}))
println(Memory{Int} === Core.Memory{Int})
println(Memory{Int} === AtomicMemory{Int})
println(Memory{Int} <: DenseVector{Int})
println(Memory{Int} <: AbstractVector{Int})
println(MemoryRef{Int} <: Ref{Int})
println(MemoryRef{Int} <: Ref{Float64})
f(::Type{Memory{Int}}) = "memory"
f(::Type{MemoryRef{Int}}) = "ref"
println(f(Memory{Int}))
println(f(MemoryRef{Int}))
# Over a type variable: the alias's fixed parameters go around it (`open_builtin`).
T = TypeVar(:T)
println(UnionAll(T, Memory{T}))
println(UnionAll(T, MemoryRef{T}))
println(UnionAll(T, AtomicMemory{T}) === AtomicMemory)

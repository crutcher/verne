# Lifted by: #4639
# Base prints a value of a type under `AbstractArray` by its own methods: this one as `1:1:3`, also inside a tuple.
struct V{T} <: AbstractUnitRange{T}
    start::T
    stop::T
end
println((V(1, 3), 2))

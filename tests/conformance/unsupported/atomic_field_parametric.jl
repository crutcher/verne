# An `@atomic` field of a parametric mutable struct (#3307, R4802): rc2 keeps the marks in the type name,
# which Verne's parametric declarations don't hold yet.
# Lifted by: #3307
mutable struct Atomic{T}
    @atomic x::T
end
println("before")
a = Atomic(1)
println(@atomic a.x)

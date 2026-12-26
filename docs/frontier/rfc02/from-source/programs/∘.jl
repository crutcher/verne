# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0556 is one program asking for ∘.
# which on the original calls selected operators.jl:1122.

# base/operators.jl:1103-1108
struct ComposedFunction{O,I} <: Function
    outer::O
    inner::I
    ComposedFunction{O, I}(outer, inner) where {O, I} = new{O, I}(outer, inner)
    ComposedFunction(outer, inner) = new{Core.Typeof(outer),Core.Typeof(inner)}(outer, inner)
end

# base/operators.jl:1122
∘(f, g) = ComposedFunction(f, g)

# Calls
v0 = ∘(-, +)
println((v0).outer((v0).inner(true)))
v1 = ∘(+, -)
println((v1).outer((v1).inner(true)))
v2 = ∘(-, -)
println((v2).outer((v2).inner(true)))
v3 = ∘(+, +)
println((v3).outer((v3).inner(true)))
v4 = ∘(!, !)
println((v4).outer((v4).inner(true)))

# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0561 is one program asking for unsplat.
# which on the original calls selected operators.jl:1400.

# base/operators.jl:1103-1108
struct ComposedFunction{O,I} <: Function
    outer::O
    inner::I
    ComposedFunction{O, I}(outer, inner) where {O, I} = new{O, I}(outer, inner)
    ComposedFunction(outer, inner) = new{Core.Typeof(outer),Core.Typeof(inner)}(outer, inner)
end

# base/operators.jl:1122
∘(f, g) = ComposedFunction(f, g)

# base/operators.jl:1400
unsplat(f) = f ∘ tuple

# Calls
println(unsplat(-).outer(4, 2))
println(unsplat(+).outer(4, 2))
println(unsplat(*).outer(4, 2))
println(unsplat(/).outer(4, 2))
println(unsplat(==).outer(4, 2))

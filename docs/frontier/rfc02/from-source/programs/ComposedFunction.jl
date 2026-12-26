# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0556 is one program asking for ComposedFunction.
# which on the original calls selected operators.jl:1107.

# base/operators.jl:1103-1108
struct ComposedFunction{O,I} <: Function
    outer::O
    inner::I
    ComposedFunction{O, I}(outer, inner) where {O, I} = new{O, I}(outer, inner)
    ComposedFunction(outer, inner) = new{Core.Typeof(outer),Core.Typeof(inner)}(outer, inner)
end

# Calls
v0 = ComposedFunction(-, +)
println((v0).outer((v0).inner(true)))
v1 = ComposedFunction(+, -)
println((v1).outer((v1).inner(true)))
v2 = ComposedFunction(-, -)
println((v2).outer((v2).inner(true)))
v3 = ComposedFunction(+, +)
println((v3).outer((v3).inner(true)))
v4 = ComposedFunction(!, !)
println((v4).outer((v4).inner(true)))

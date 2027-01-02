# Lifted by: #4641
# Base's `!(f::Function) = (!) ∘ f`: a `ComposedFunction`, no `MethodError`.
struct F <: Function
    x::Int
end
println((!F(1)) isa Function)

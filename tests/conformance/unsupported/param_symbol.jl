# A symbol as a type's parameter.
# Lifted by: #1237
struct R{T} end
f(::R{:up}) = 1
f(::R{:down}) = 2
println(f(R{:down}()))

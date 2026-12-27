# A concrete type prints the parameter inside braces.
# Also needs parametric struct lowering (#1702).
# Lifted by: #1225
struct Box{T}
    value::T
end
println(Box{Int})

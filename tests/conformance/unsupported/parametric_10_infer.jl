# The default constructor infers the parameter from the field.
# Also needs parametric struct lowering (#1702) and constructors.
# Lifted by: #1236
struct Box{T}
    value::T
end
println(typeof(Box(3)) === Box{Int})

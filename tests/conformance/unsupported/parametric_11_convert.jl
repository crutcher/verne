# An explicit parameter converts the constructor argument to the field type.
# Also needs parametric struct lowering (#1702) and constructors.
# Lifted by: #1236
struct Box{T}
    value::T
end
b = Box{Int}(3.0)
println(b.value, " ", typeof(b.value))

# A method reads the declared parameter even when the field holds an Int.
# Also needs parametric struct lowering (#1702) and constructors.
# Lifted by: #1236
struct Box{T}
    value::T
end
parameter(b::Box{T}) where T = T
println(parameter(Box{Number}(1)))

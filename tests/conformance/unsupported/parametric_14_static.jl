# A method reads the declared parameter even when the field holds an Int.
# Also needs parametric structs' default constructors (#1703).
# Lifted by: #1236, #1503
struct Box{T}
    value::T
end
parameter(b::Box{T}) where T = T
println(parameter(Box{Number}(1)))

# An explicit parameter converts the constructor argument to the field type.
# The inner default constructor (#1703) converts it.
struct Box{T}
    value::T
end
b = Box{Int}(3.0)
println(b.value, " ", typeof(b.value))

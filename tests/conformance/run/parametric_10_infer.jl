# The default constructor infers the parameter from the field.
# The outer default constructor (#1703) gives it.
struct Box{T}
    value::T
end
println(typeof(Box(3)) === Box{Int})

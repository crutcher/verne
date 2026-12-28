# A concrete type prints the parameter inside braces.
struct Box{T}
    value::T
end
println(Box{Int})

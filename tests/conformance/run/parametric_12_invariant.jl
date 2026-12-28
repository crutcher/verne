# Box{Int} is not a subtype of Box{Integer}.
struct Box{T}
    value::T
end
println(Box{Int} <: Box{Integer})

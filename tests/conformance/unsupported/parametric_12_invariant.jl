# Box{Int} is not a subtype of Box{Integer}.
# Also needs parametric struct lowering (#1702).
# Lifted by: #1236
struct Box{T}
    value::T
end
println(Box{Int} <: Box{Integer})

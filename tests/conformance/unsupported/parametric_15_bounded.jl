# An upper bound on a method parameter sends floats to the fallback.
# Also needs parametric struct lowering (#1702) and constructors.
# Lifted by: #1236
struct Box{T}
    value::T
end
classify(b::Box{T}) where T<:Integer = "integer"
classify(b) = "other"
println(classify(Box(2)), " ", classify(Box(2.5)))

# An upper bound on a method parameter sends floats to the fallback.
# `classify(Box(2.5))`: whether `Box{Float64}` is under `Box{T} where T<:Integer` is a question the
# refutation of open signatures doesn't decide yet (#1236): refused, R1580.
# Lifted by: #1236
struct Box{T}
    value::T
end
classify(b::Box{T}) where T<:Integer = "integer"
classify(b) = "other"
println(classify(Box(2)), " ", classify(Box(2.5)))

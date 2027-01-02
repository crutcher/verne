# `Type` as an argument prints as `Type`, not as the store's `AnyType` (#1006).
struct P{T}
    x::Int
end
println(Tuple{Type})
println(P{Type})
println(P{Type}(1))
println((P{Type}(1), Union{Nothing, Type}, Tuple{Type, Int}))

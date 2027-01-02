# `new(x)` inside `P{T}(x) where T` makes a `P{T}` and converts to its fields' types (#1704).
struct Pos{T}
    x::T
    Pos{T}(x) where {T} = new(x)
end
println(Pos{Int}(3)); println(Pos{Float64}(3))

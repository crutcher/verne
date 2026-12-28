# A call of a parametric struct's wrapper itself, `Q(1, 2)` (#1503): Julia dispatches it on
# `Tuple{Type{Q}, Int64, Int64}`. Verne looks the callee up as its kind and reads each signature's callee
# element by hand: `Type{Q}` itself matches, `Type{Q{T}}` doesn't, so `Q(x::T, y::T) where T` runs with its
# static parameter. `Q{Int}(3)` reaches `(::Type{Q{T}})(x) where T` past `Q`'s own method, and calls of
# other functions still dispatch beside both.
struct Q{T}
    x::T
    y::T
end
Q(x::T, y::T) where T = (x, y, T)
println(Q(1, 2))
println(Q(1.5, 2.5))
(::Type{Q{T}})(x) where T = (T, x)
println(Q{Int}(3))
println(Q(1, 2))
f(x) = x + 1
println(f(2))
g(a, b) = a * b
println(g(2, 3))

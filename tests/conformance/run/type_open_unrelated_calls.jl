# A method over `Type{X{T}} where T` (#3234) beside unrelated calls: dispatch refutes those calls by
# their other elements, so `f(1)`, `f()` and `println` still run (#1236; R1580 before).
struct P{T}
    x::T
end
g(::Type{P{T}}) where T = 1
h(::Type{Vector{T}}, n) where T = 2
f(x) = x + 1
f() = 0
println(f(1))
println(f())
println(length((1, 2)))
println(f(2), " ", f(3))

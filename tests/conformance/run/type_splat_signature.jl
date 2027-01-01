# Declared types use the same groups as type expressions (#2787).
f(x::Union{(Int, Bool)...}) = 1
f(x) = 2
println(f(true), f(1.5))

const Small = (Int8, Int16)
g(x::Union{Small..., Bool}) = 3
g(x) = 4
println(g(Int8(1)), g(false), g(1))
struct PairBox
    pair::Tuple{Small...}
end
println(fieldtype(PairBox, 1) === Tuple{Int8, Int16})

# The outer splat makes a vararg. The inner one supplies the element type.
v(x::Union{Small...}...) = length(x)
println(v(Int8(1), Int16(2)))
# A static parameter keeps its binding across a tuple and two adjacent groups.
h(x::Tuple{T, Small..., ()..., T}) where T = T
println(h((1, Int8(1), Int16(2), 3)))

# Each call runs once when the method is defined.
function observe(i, t)
    println(i)
    t
end
pack(i, t) = (observe(i, t),)
k(t::Tuple{observe(1, Int), pack(2, Int)..., observe(3, Bool)}) = 10
println(k((1, 2, true)))

# The default constructor must not repeat a field type's side effects.
struct Measured
    flag::Bool
    value::Tuple{pack(4, Int)...}
end
println(Measured(true, (1,)).value)

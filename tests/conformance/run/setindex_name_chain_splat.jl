# A chain whose first left side is a name and whose next is an index with a splat, `r = (g[i, s...] = v)`
# (#2603): 1.14 evaluates `v` first, then the indices (`expand_assignment`). Nested, it would bind the
# indices before `v`.
mutable struct Box
    x::Int
    y::Int
end
function Base.setindex!(b::Box, v, i, j)
    println("setindex! ", v, " ", i, " ", j)
    b.x = v + i + j
    b
end
p(s, v) = (println(s); v)
g = Box(1, 2)
s = (3,)
println("start")
r = (g[p("i", 1), p("s", s)...] = p("v", 7))
println(r, g)

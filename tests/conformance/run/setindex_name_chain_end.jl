# A chain whose first left side is a name and whose next is an index naming `end` or `begin`,
# `x = a[end] = v` (#2603): 1.14 evaluates `v` first, then `a` and `lastindex(a)` (`expand_assignment`),
# then assigns `x`. Nested, `x = (a[end] = v)`, it would read `a` before `v`.
mutable struct Box
    x::Int
    y::Int
end
function Base.setindex!(b::Box, v, i)
    println("setindex! ", v, " ", i)
    i == 1 ? (b.x = v) : (b.y = v)
    b
end
Base.lastindex(b::Box) = (println("lastindex"); 2)
Base.firstindex(b::Box) = (println("firstindex"); 1)
p(s, v) = (println(s); v)
b = Box(1, 2)
println("start")
x = p("a", b)[end] = p("v", 5)
println(x, b)
x = b[begin] = p("v", 6)
println(x, b)
f(b) = (x = b[end] = p("v", 8); x)
println(f(b), b)

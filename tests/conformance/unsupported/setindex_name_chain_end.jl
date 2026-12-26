# A chain whose first left side is a name and whose next is an index naming `end`, `x = a[end] = v`
# (#2603): 1.14 evaluates `v` first, then `a` and `lastindex(a)` (`expand_assignment`). Verne nested it,
# `x = (a[end] = v)`, which reads `a` before `v`, so it refuses the form until it follows 1.14's order.
# Lifted by: #2603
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

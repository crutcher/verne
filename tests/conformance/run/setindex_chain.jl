# A chain with an indexed left side, `a[i] = b[j] = v` (#2090): 1.14 evaluates `v` first, then assigns each
# left side, the innermost first (`expand_assignment`); a name at the end is read again for each.
mutable struct Box
    x::Int
    y::Int
end
function Base.setindex!(b::Box, v, i)
    println("setindex! ", b.x, " ", v, " ", i)
    i == 1 ? (b.x = v) : (b.y = v)
    b
end
Base.lastindex(b::Box) = (println("lastindex ", b.x); 2)
p(s, v) = (println(s); v)
b = Box(1, 2)
c = Box(3, 4)
b[p("i", 1)] = c[p("j", 2)] = p("v", 5)
println(b, c)
r = (b[2] = x = p("v", 7))
println(r, x, b)
b[end] = c[1] = 9
println(b, c)
y = 6
z = (c[2] = b[1] = y)
println(z, b, c)
f(b, c) = b[1] = c[end] = 8
println(f(b, c), b, c)

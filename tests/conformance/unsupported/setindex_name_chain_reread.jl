# A chain whose first left side is a name and whose last value is a name, `x = a[i] = y` (#2603): 1.14
# reads `y` again for each left side (`expand_assignment`), after `setindex!`, which here rebinds it.
# Verne nested it, `x = (a[i] = y)`, which reads `y` once, so it refuses the form until it follows 1.14.
# Lifted by: #2603
mutable struct Box
    x::Int
    y::Int
end
function Base.setindex!(b::Box, v, i)
    println("setindex! ", v, " ", i)
    global y = 99
    i == 1 ? (b.x = v) : (b.y = v)
    b
end
b = Box(1, 2)
y = 6
println("start")
x = b[1] = y
println(x, " ", y, " ", b)

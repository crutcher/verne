# Case 0010 (#3668). rc2 rereads y and prints 99 99 Box(6, 2). The saved value gives 6 99 Box(6, 2).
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

# A call of a function `Base.f(x::P) = …` made Base's (#3247, layer 2) that no method of the program's takes:
# `empty!(1)`. rc1's Base has `empty!`'s other methods (`empty!(a::Vector)`, `empty!(d::Dict)`, …), which Verne
# doesn't hold, so a miss is refused (R1573), never a `MethodError` of Verne's own.
# Lifted by: #2065
mutable struct Buffer
    size::Int
end
Base.empty!(b::Buffer) = b.size = 0
b = Buffer(3)
empty!(b)
println(b.size)
println(empty!(1))

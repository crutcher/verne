# A method of a Base function Verne holds no value for (#3259, #3247 layer 2): `Base.empty!(b::B) = …`, Base64's
# and Markdown's buffer.jl:15. Defining it reads `Base.empty!` as `Core.typeof(Base.empty!)`, which makes Base's
# `empty!` as `import Base: empty!` would; the method is on the program's own type, so a call of it runs it.
mutable struct Buffer
    size::Int
end
println(1)
Base.empty!(b::Buffer) = b.size = 0
b = Buffer(3)
empty!(b)
println(b.size)
function Base.copy!(a::Buffer, c::Buffer)
    a.size = c.size
    return a
end
println(copy!(b, Buffer(4)).size, " ", Base.copy!(b, Buffer(6)) === b, " ", b.size)
println(typeof(empty!), " ", empty! === Base.empty!)

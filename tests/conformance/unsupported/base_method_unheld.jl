# A method of a Base function Verne holds no value for (#3259): `Base.empty!(b::B) = …`, Base64's and
# Markdown's buffer.jl:15. Defining it reads `Base.empty!`, an export Verne holds no value for, which is
# refused (R2500) until Base's source gives `empty!` with all of rc1's methods.
# Lifted by: #2065
mutable struct Buffer
    size::Int
end
println(1)
Base.empty!(b::Buffer) = b.size = 0
b = Buffer(3)
empty!(b)
println(b.size)

# A mutable struct with parameters (#1237).
mutable struct Bx{T}
    x::T
end
b = Bx(1)
b.x += 4
println(b.x)

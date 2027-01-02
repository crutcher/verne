# A mutable struct with a parameter and functions that change it (#1237).
mutable struct Stack{T}
    n::Int
    a::T
    b::T
    c::T
end
Stack(x) = Stack(0, x, x, x)
function push(s::Stack{T}, v::T) where T
    s.n == 0 ? (s.a = v) : s.n == 1 ? (s.b = v) : (s.c = v)
    s.n += 1
    return s
end
top(s::Stack) = s.n == 1 ? s.a : s.n == 2 ? s.b : s.c
s = Stack(0.0)
push(s, 1.5); push(s, 2.5)
println(top(s)); println(s.n); println(typeof(s))

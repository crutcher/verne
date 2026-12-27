mutable struct A
    x::Int
end
f(a) = (a.z = 1)
f(A(1))

# A type or function a user module declares prints with its module's name (#2353): Main can't see it by
# its own name, so rc1's `show_type_name` writes `Main.M.` before it. A function prints bare, but its type
# is `typeof(Main.M.f)`.
module M
abstract type A end
struct S <: A
    x::Int
end
mutable struct Box
    v
end
f(x::Int) = x + 1
g() = 2
module N
struct S
    y
end
end
end
struct S
    z
end
println(M.S(1))
println(M.S)
println(typeof(M.S(1)))
println(M.N.S(2), " ", S(3))
println(Union{Int64, M.S})
println(Tuple{M.S, Int64})
println(Tuple{typeof(M.g)})
println(M.Box(M.S(4)))
println(M.S(1) isa M.A, " ", M.S <: M.A)
println(M.f)
println(typeof(M.f))
println(string(M.S))
const T = M.S
println(T(5))
x = M.N.S
println(x(6))

# How a user module's types and functions print once Main sees them by name (#2844): rc1's
# `show_type_name` decides at each print, so a value made before Main's `using` prints bare after it, inside
# tuples, fields, `string`, `repr` and interpolation too. A function's own value is unchanged: `print` writes
# its bare name and `show` (in a tuple) its qualified one. An explicit import sees a type the module doesn't
# export, and a binding of Main's own of the name makes the module's type print qualified again.
module A
export f, S, Box
f() = 1
struct S
    x
end
struct Box
    s
end
end
module B
struct Q
    x::Int
end
end
module C
export T
struct T end
end
x = A.S(1)
println(x)
println(typeof(A.f))
using .A
println(x)
println(S(2), " ", Box(S(3)), " ", typeof(f))
println((x, f, 1))
println(string(S), " ", repr(S(4)), " $(Box(x))")
println(typeof(Box(1)))
println(f, " ", typeof(A.f))
println(B.Q(1))
using .B: Q
println(Q(1), " ", Q, " ", typeof(Q(2)))
using .C
println(C.T())
T = 3
println(C.T(), " ", T)

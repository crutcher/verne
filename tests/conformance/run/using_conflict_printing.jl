# Two modules Main uses export the same names (#2844): rc1 warns of nothing at the second `using`, and a
# name both export prints qualified again, as Main no longer sees it by that name (a use of it is an
# `UndefVarError`, reports/using_conflict.jl). A name only one exports still prints bare, and each module's
# function is called by its qualified name.
module A
export f, S, g
f() = 1
g() = 3
struct S
    x
end
end
module B
export f, S
f() = 2
struct S
    y
end
end
using .A
println(A.S(1), " ", typeof(A.f), " ", typeof(g))
using .B
println(A.S(1), " ", B.S(2), " ", typeof(A.f), " ", typeof(B.f), " ", typeof(g))
println(g(), " ", A.f(), " ", B.f())

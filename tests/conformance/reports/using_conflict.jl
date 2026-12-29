# Two modules Main uses export a function of the same name (#2844): its use is rc1's `UndefVarError` with
# the ambiguity hint, and rc1 warns of nothing at the `using`.
module A
export f
f() = 1
end
module B
export f
f() = 2
end
using .A, .B
println(A.f())
f()

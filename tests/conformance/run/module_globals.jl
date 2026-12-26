# Module blocks' globals (#2353): a module's statements bind in it, its functions read its globals when
# called, a nested module is bound in its parent, and a name defined in a module isn't Main's.
z = 5
module A
z = 1
const c = 2
g(x) = x + z + c
module B
y = 10
end
end
println(A.g(100))
A.z = 50
println(A.g(100))
println(z)
println(A.B.y)
f() = 1
module C
f() = 2
end
println(f())
println(C.f())
module A
h() = 3
end
println(A.h())

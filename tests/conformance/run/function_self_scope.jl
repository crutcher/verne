var"#self#" = 9
f(x = var"#self#") = x
println(f())

g(; a = 1, b = var"#self#") = b
println(g(a = 2))

h(; a = 1) = var"#self#"
println(h())

# With two or more defaults left, the method saves its own function before it evaluates the first.
p(y = var"#self#", z = 2) = (y, z)
println(p())
q(x, y = var"#self#", z = y + 1, w = var"#self#" + z) = (x, y, z, w)
println(q(0), q(0, 1), q(0, 1, 2))
r(y = var"#self#", z = 2; k = 1) = (y, z, k)
println(r(), r(k = 5))

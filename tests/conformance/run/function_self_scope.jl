var"#self#" = 9
f(x = var"#self#") = x
println(f())

g(; a = 1, b = var"#self#") = b
println(g(a = 2))

h(; a = 1) = var"#self#"
println(h())

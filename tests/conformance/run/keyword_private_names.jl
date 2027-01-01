var"#kws#" = 9
f(; a=var"#kws#", b=1) = a
println(f(b=2))

g(; a=1) = var"#self#" === g
println(g())

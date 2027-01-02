# `!f` of a function is a function (#2057, #4641).
f(x) = x > 1
g = !f
println(g(1))

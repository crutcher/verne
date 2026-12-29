# A default's value is computed outside its own parameter (#745), as Julia 1.14 lowers it: so it can call a
# function, or read a global, with the parameter's name; a later default sees it.
f(a, length = length(a)) = length
println(f((1, 2, 3)), f((1, 2), 7))
n(a, first = first(a), last = last(a)) = (first, last)
println(n(2:7), n(2:7, 0))
b = 7
g(a, b = b) = (a, b)
println(g(1), g(1, 2))
c = 8
k(a, b = c, c = 2) = (a, b, c)
println(k(1), k(1, 5))
# The last default runs after the arguments before it. See function_default_forward.jl for two defaults.
h(x, y = (x = 10; 5)) = (x, y)
println(h(1))
p(x = (println(1); 2), y = (println(3); x)) = (x, y)
println(p())

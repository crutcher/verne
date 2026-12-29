# Keyword methods (#1851) called without keywords: the plain method calls the body with each default.
scaled(x; by = 2) = x * by
println(scaled(3))
q(a, b = 2; c = a + b, d = c * 2) = (a, b, c, d)
println(q(1))
println(q(1, 5))
typed(x; k::Int = 7) = x + k
println(typed(1))
function counted(n; start = 0, step = 1)
    s = start
    for i in 1:n
        s += step
    end
    s
end
println(counted(4))
println(var"#scaled#kw_body#1"(10, scaled, 3))

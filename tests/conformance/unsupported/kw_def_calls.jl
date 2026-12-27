# Keyword methods (#1851) called with keywords: the NamedTuple's values replace the defaults.
# Lifted by: #1851
scaled(x; by = 2) = x * by
println(scaled(3; by = 4))
q(a, b = 2; c = a + b, d = c * 2) = (a, b, c, d)
println(q(1; d = 0))
println(q(1, 3; c = 10))
h(n; s = 0) = n == 0 ? s : h(n - 1; s = s + n)
println(h(4))

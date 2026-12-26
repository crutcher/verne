# A destructured parameter (#2079) that names another of its own names is a syntax error from
# lowering, after what runs before.
println(1)
f((a, b), (c, a)) = a

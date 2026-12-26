# A destructured parameter (#2079) named as a static parameter is a syntax error from lowering, after
# what runs before.
println(1)
f(x, (T, b)) where T = x

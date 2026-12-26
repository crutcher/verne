# A destructured parameter (#2079) named as an argument is a syntax error from lowering, after what
# runs before; this one is found before the repeated `b`, its name first.
println(1)
f((a, b, b), a) = a

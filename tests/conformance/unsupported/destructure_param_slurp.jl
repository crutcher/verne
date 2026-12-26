# Slurping in a destructured parameter (#2079), `(a, b...)`: Verne refuses `a, b... = x` too (#2066).
# Lifted by: #2066
f((a, b...)) = (a, b)
println(f((1, 2, 3)))

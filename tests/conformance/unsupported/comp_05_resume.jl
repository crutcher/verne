# Passing the returned state resumes at the next input.
# Lifted by: #2071
square(x) = x * x
g = (square(x) for x in 2:4)
y, state = iterate(g)
println(y, " ", iterate(g, state)[1])

# A dotted operator supplies one argument per element to the outer call.
# Lifted by: #2093
twice(x) = 2 * x
println(twice.((1, 2) .+ 3))

# A dotted call on one number returns a scalar.
# Lifted by: #2093
twice(x) = 2 * x
println(twice.(3))

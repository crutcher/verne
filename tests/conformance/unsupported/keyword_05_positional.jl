# A keyword default can read a positional argument.
# Lifted by: #1851
next(x; stop = x + 1) = stop
println(next(6))

# A keyword default can read a positional argument.
next(x; stop = x + 1) = stop
println(next(6))

# A method with a keyword parameter (#1851); keyword calls of builtins run.
println(1)
scaled(x; by = 2) = x * by
println(scaled(3; by = 4))

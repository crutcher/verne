# An anonymous function's own `local x` of its argument (#1054).
println(1)
g = x -> (local x = 1; x)

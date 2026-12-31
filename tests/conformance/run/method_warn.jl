# Defining a method does not run its logging, even when the method is called (#3064).
f(x) = (x < 0 && @warn "neg"; x + 1)
println(f(1))
g(x) = @time @show x
h(x) = @isdefined x
println("defined")

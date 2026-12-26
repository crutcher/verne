# A method's own `local x` of its argument `x` is a syntax error from lowering (#1054), after what runs
# before it.
println(1)
f(x) = (local x = 3; x)
println(f(1))

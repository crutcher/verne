# Bind the callee by its Core global. Read local arguments once, in order (#2787).
function build(H, xs, iterate, apply_type)
    H{xs...}
end
println(build(Tuple, (Bool, Int), 0, 1))
println(build(Union, (Bool, Int), 0, 1))
function mark(n, x)
    println(n)
    x
end
println(mark(1, Tuple){mark(2, Int), mark(3, (Float64,))..., mark(4, Bool)})
# Only the global in Core gets the type operation.
apply_type(x...) = 7
xs = (Bool,)
println(apply_type(xs...))
println(Tuple{xs...})

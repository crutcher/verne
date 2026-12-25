# Whether a StackOverflowError from a callee inferred :nothrow reaches a `catch`: compiled vs interpreted try.
f(n::Int) = n == 0 ? 0 : f(n - 1)
println("effects of f(::Int): ", Base.infer_effects(f, (Int,)))
inner() = try f(10^7); "no overflow" catch e; "caught " * string(typeof(e)) end
barrier() = try Base.inferencebarrier(f)(10^7); "no overflow" catch e; "caught " * string(typeof(e)) end
println("try in a compiled function, opaque callee: ", barrier())
r = try f(10^7); "no overflow" catch e; "caught " * string(typeof(e)) end
println("try at top level (interpreted): ", r)
println("try in a compiled function, callee inferred :nothrow: ", inner())  # uncaught: the try was removed

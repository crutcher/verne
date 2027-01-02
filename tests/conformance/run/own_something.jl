# The program's `something` is its own function, not Base's (#4638): a call that none of its methods takes is Julia's
# `MethodError`, and no method of Base's that the prelude lacks counts.
something(x::String) = 5
println(something("a"))
something(3)

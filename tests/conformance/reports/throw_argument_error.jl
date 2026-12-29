# `throw` of Base's own `ArgumentError` from inside a method (#2732): `ArgumentError: ` and its message.
f(n) = n < 0 ? throw(ArgumentError("n must be at least 0")) : n
println(f(1))
f(-1)

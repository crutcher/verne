# `x = (g(); y = f())`: rc2 runs `g()` (here a method definition of `x`), then declares `x`, then
# `y = f()`, then fails assigning `x`, a function's constant (#3538).
f() = 5
println(1)
x = (x() = 1; y = f())
println(x)

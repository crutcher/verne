# An empty destructured parameter (#2079), `f(())`, which takes any empty iterable.
# Lifted by: #2079
f(()) = 1
println(f(()))

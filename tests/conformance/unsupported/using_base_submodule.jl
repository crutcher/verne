# `using` of a module inside Base (#2845): Verne makes `Base.Iterators`, but holds no value for most of
# its own names (`take`, `drop`, `zip`), so a read of one through `using` is refused.
# Lifted by: #3152
println(1)
using Base.Iterators
println(Iterators)
t = take(1:5, 2)
println(t)

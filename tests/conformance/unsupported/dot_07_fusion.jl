# Nested dots finish both calls on one element before starting the next.
# Lifted by: #2093
inner(x) = (println("inner ", x); x + 1)
outer(x) = (println("outer ", x); 2 * x)
println(outer.(inner.((1, 2))))

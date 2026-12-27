# An ordinary call between dots waits for the whole inner result.
# Lifted by: #2093
inner(x) = (println("inner ", x); x + 1)
outer(x) = (println("outer ", x); 2 * x)
keep(xs) = (println("keep ", xs); xs)
println(outer.(keep(inner.((1, 2)))))

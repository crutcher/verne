# A named tuple's values are read in order, after its type is made (#2044), and a field's value may be an
# assignment, which assigns as any does.
f(k) = (println(k); k)
println((p = f(1), q = f(2)))
println((a = (b = 5),))
println(b)

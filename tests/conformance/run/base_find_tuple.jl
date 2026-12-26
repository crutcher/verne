# Base's `findfirst` and `findlast` of a predicate over a tuple, and `reverse` of a tuple (#2065, #2608):
# the builtins stand in for strings' methods, and defer these calls (R1507) to rc1's own methods, Julia
# source from the small prelude (`tuple.jl:527-547`, `tuple.jl:673-676`), with Base's own helpers
# `_findfirst_rec`, `_findlast_rec`, `tail`, `argtail`, `revargs` and `isnothing` bound in Base.
above(x) = x > 2
seven(x) = x == 7
println(findfirst(above, (1, 2, 3, 4)))
println(findlast(above, (1, 2, 3, 4)))
println(findfirst(seven, (1, 2)))
println(findlast(seven, (1, 2)))
println(findfirst(above, ()))
println(findfirst(above, (5,)))
println(findlast(x -> x < 2, (1, 0, 2)))
println(reverse((1, 2, 3)))
println(reverse(()))
println(reverse((1, "a", 'b')))
println(isnothing(nothing), isnothing(1))
println(Base.tail((1, 2, 3)))
println(findfirst("l", "hello"), reverse("abc"))

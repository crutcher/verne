# Julia compares tuples at the first unequal element, then by length (#2925).
println(isless((:a,), (:b,)), " ", isless((:a,), (:a,)), " ", isless((:a,), (:a, :b)))
println(isless(((:a, true), :b), ((:a, 1), :c)), " ", isless(((:b,), 0), ((:a,), 1)))
println(isless((), ()), " ", isless((false,), (1,)), " ", isless((-1,), (0,)))
println(isequal(:a, :a), " ", isequal(:a, :b), " ", isequal(((:a, true),), ((:a, 1),)))
println(isequal((:a,), (:a, :b)), " ", isequal((:a, 1), (:b, 1)), " ", isequal((), ()))

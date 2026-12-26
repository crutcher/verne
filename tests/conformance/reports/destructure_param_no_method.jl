# A typed destructured parameter (#2079) given another type: a MethodError, its candidate unnamed.
f((a, b)::Int) = a
f((1, 2))

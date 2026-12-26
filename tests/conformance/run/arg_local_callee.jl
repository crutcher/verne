# A call method's callee is an argument: `local q` of it is the same error (#1054).
println(1)
(q::Int)(y) = (local q; y)

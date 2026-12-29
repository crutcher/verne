# One for an argument that Base's constructor doesn't take: the type's own calls go on working (#2910).
# Lifted by: #2910
println(Real(4))
Real(x::String) = 3
println(Real(5), " ", Real("a"))

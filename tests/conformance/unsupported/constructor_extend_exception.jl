# One on a type that Base's own source declares in Verne (#2910).
# Lifted by: #2910
println(ErrorException("a").msg)
ErrorException(x::Int) = 3
println(ErrorException(1))
println(ErrorException("b").msg)

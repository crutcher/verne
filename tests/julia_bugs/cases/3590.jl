x = Float64(typemin(Int))
println(rationalize(BigInt, x; tol=0))
println(Rational(x))

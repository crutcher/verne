f(x) = 0.0 * min(0.0 - x, 1.0)
println(signbit(0.0 * min(0.0 - 0.0, 1.0)))
println(signbit(Base.inferencebarrier(f)(0.0)))

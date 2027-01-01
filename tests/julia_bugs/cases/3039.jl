x = Base.inferencebarrier(nextfloat(0.0))::Float64
println(x / x == 1)
println(x / complex(x) == 1)

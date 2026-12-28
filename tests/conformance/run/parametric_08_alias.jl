# A constant alias for an open tuple type selects a method.
const EndsInInt = Tuple{T, Int} where T
choose(x::EndsInInt) = 1
choose(x) = 0
println(choose(("a", 2)), " ", choose((2, "a")))

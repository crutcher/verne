g(x, b) = (T = b ? Int : Union{}; x isa T)
println(1 isa Union{})
println(g(1, false))

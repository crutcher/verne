f(x::Int, y) = 1
f(x::Int, y) = 2
isempty(ARGS) || f(1, 1)
f(x, y::Int) = 3
println(f(1, 1))

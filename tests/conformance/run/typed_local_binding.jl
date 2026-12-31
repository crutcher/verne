T = Float64
f(x::T) where T = (local y::T = x; typeof(y))
println(f(1))

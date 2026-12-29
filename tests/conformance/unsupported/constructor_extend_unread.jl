# One on a type of Base's that Verne has no value for yet: `Dict()` is still Base's (#2910).
# Lifted by: #2910
println(1)
Dict(x::Int) = 3
println(Dict(1))
println(length(Dict()))

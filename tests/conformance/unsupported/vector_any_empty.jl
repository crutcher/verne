# `Any[]`, an empty `Vector{Any}`: `Vector{Any}` isn't a declared instance yet (#2060).
# Lifted by: #2060
x = Any[]
println(length(x))

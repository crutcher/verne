# Adding nothing to integers gives a union element type.
# Lifted by: #2061
v = [1, nothing]
println(eltype(v))

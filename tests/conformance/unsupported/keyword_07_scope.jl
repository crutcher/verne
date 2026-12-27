# A later keyword is out of scope in an earlier default.
# Lifted by: #1851
step = 9
offset(; first = step, step = 1) = (first, step)
println(offset(step = 3))

# Plain printing drops the f0 that repr adds to a short decimal.
# Lifted by: #1523
x = 1f-2
println(x, " ", repr(x))

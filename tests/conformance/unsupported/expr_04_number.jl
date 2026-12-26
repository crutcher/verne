# Quoting an integer gives the integer itself.
# Lifted by: #1447
x = :(42)
println(typeof(x), " ", x)

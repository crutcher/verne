# The first request runs the generator body only for the first value.
# Lifted by: #2071
square(x) = (println("visit ", x); x * x)
g = (square(x) for x in 2:4)
println("ready")
println(iterate(g)[1])

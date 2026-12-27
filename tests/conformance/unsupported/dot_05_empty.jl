# An empty tuple makes no calls to the function.
# Lifted by: #2093
visit(x) = (println("visit ", x); x)
println(visit.(()))

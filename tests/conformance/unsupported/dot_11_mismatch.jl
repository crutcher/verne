# Incompatible tuple lengths raise DimensionMismatch before any element call.
# Also needs try/catch.
# Lifted by: #2093
pair(x, y) = (println("pair ", x, " ", y); 10 * x + y)
try
    println(pair.((1, 2), (3, 4, 5)))
catch err
    println(typeof(err))
end

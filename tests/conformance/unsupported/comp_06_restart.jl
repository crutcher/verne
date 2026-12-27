# A second pass over the same range generator runs the body again.
# Lifted by: #2071
square(x) = (println("visit ", x); x * x)
g = (square(x) for x in 2:3)
for pass in 1:2
    for y in g
        println(pass, " ", y)
    end
end

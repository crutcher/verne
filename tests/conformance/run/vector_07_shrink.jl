# Iteration stops before an element removed during the loop.
v = Any[1, 2, 3]
for x in v
    if x == 1
        pop!(v)
    end
    println(x)
end

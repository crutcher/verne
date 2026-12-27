# Iteration stops before an element removed during the loop.
# Lifted by: #2060
v = Any[1, 2, 3]
for x in v
    if x == 1
        pop!(v)
    end
    println(x)
end

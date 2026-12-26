# Iteration visits an element appended during the loop.
# Lifted by: #2060
v = Any[1, 2]
for x in v
    if x == 1
        push!(v, 3)
    end
    println(x)
end

# Iteration visits an element appended during the loop.
v = Any[1, 2]
for x in v
    if x == 1
        push!(v, 3)
    end
    println(x)
end

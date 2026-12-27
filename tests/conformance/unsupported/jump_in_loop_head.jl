# A `break` in a `while`'s condition, or in what a `for` goes over, leaves that loop, not the one around it
# (Julia's `expand-while` and `expand-for` put them inside the loop's exit). Verne gave them the enclosing
# loop, and refuses them until it models this (#962).
# Lifted by: #962
println(0)
for i in 1:2
    while (break; true)
    end
    println(i)
end
println(99)

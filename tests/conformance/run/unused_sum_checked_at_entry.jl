# An unused `x + 1` may be left out of a call only where nobody can tell (#4036, #4418): each of these calls asks for the same
# body, and some of them need the sum.
f(x) = (x + 1; x)
println(f(5))
println(f(2.5))
println(f(6))

# In a loop, and in a body that reads the sum elsewhere.
function g(n)
    s = 0
    i = 0
    while i < n
        i + 1
        i += 1
        s += i
    end
    s
end
println(g(10))

# A module's own `+`, where the same words call something else.
module Own
    const + = (a, b) -> (println("own"); 0)
    f(x) = (x + 1; x)
end
println(Own.f(5))
println(f(8))

# Main binds `+` itself, between two calls of a body that is there already.
+ = (a, b) -> println("mine")
println(f(9))

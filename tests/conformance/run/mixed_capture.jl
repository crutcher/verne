# Defining outer must not try to extend a closure type it could not declare.
function outer(n)
    h(x::Int) = x * n
    h(x::Bool) = !x
    (h(2), h(true))
end
println(7)
println(outer(5))

# An unused function with captures leaves its neighbour's methods alone.
function other(n)
    if false
        h(x::Bool) = !x
        h(x::Int) = x * n
    end
    k(x) = x + 1
    k(x, y) = x + y
    (k(2), k(3, 4))
end
println(other(5))

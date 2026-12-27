# The range is fixed at creation while the body sees the updated local.
# Also needs a closure that captures a reassigned local.
# Lifted by: #2071
function visit()
    n = 2
    g = (n * x for x in 1:n)
    n = 3
    for y in g
        println(y)
    end
end
visit()

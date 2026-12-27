# Same visible words, different capacity. Read through an alias taken
# before the possible reallocation.
function before_growth(a)
    b = reshape(a, (1,))
    sizehint!(a, 2; shrink=false)
    a[1] = 2
    b[1]
end
x = copy(Int64[1])
y = copy(x)
sizehint!(y, 2)
@assert x == y
println((before_growth(x), before_growth(y)))
println((x, y))

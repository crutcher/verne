# Destructuring parameters (#2079): a parameter written as a tuple is destructured at the start of the
# body, as `local (a, b) = arg`; its names are the body's locals.
f((a, b)) = a + b
println(f((1, 2)))

# Two of them, and a plain parameter between.
g((a, b), x, (c, d)) = (a, b, x, c, d)
println(g((1, 2), 3, (4, 5)))

# Nested, one element, and `_`.
nested((a, (b, c))) = a * 100 + b * 10 + c
println(nested((1, (2, 3))))
one((x,)) = x
println(one((7,)))
mid((_, len, _)) = len
println(mid((1, 2, 3)))

# Any iterable: a range.
pair((a, b)) = (b, a)
println(pair(1:2))

# The names are locals: a global of the same name is untouched, and the body may assign them.
a = 10
bump((a, b)) = (a = a + 1; a + b)
println(bump((1, 2)), " ", a)

# The function's own name may be one of them.
self((self, b)) = self + b
println(self((1, 2)))

# Long form, with a loop over them.
function total((xs, k))
    s = 0
    for x in xs
        s += x * k
    end
    s
end
println(total((1:3, 2)))

# Destructuring parameters (#2079): typed, with a default, splatted, anonymous, with a return type, and
# in a call method.
typed((a, b)::Tuple{Int, Int}) = a - b
println(typed((5, 3)))

# With a default: only the method that takes it destructures it.
deflt((a, b) = (1, 2)) = a * b
println(deflt(), " ", deflt((3, 4)))

# A typed default, then another default.
both((a, b)::Tuple{Int, Int} = (1, 2), c = 3) = a + b + c
println(both(), " ", both((4, 5)), " ", both((4, 5), 6))

# A plain parameter before one with a default.
state(x, (i, n) = (1, 0)) = (x, i, n)
println(state(:s), " ", state(:s, (2, 3)))

# Splatted: the rest of the arguments, destructured.
rest((a, b)...) = a - b
println(rest(10, 3))

# Anonymous functions.
h = ((a, b),) -> a + b
println(h((1, 2)))
k = function (x, (a, b))
    x + a * b
end
println(k(1, (2, 3)))

# With a declared return type.
rt((a, b))::Float64 = a + b
println(rt((1, 2)))

# A call method.
struct Q end
(q::Q)((a, b)) = a * b
println(Q()((6, 7)))

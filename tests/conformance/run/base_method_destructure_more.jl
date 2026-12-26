# Destructuring a program's own iterators (#2065): rc1's `indexed_iterate(I, i)` and
# `indexed_iterate(I, i, state)`, run from the small prelude, call each program's `iterate`; a tuple's
# destructuring is the builtin's. `Base.indexed_iterate` is Base's function, shown with its module.
struct Count
    n::Int
end
Base.iterate(c::Count, s = 1) = s > c.n ? nothing : (s * 10, s + 1)
mutable struct Down
    k::Int
end
Base.iterate(d::Down, s = d.k) = s == 0 ? nothing : (s, s - 1)
x, y, z = Count(3)
println(x + y + z)
f, = Count(2)
println(f)
u, v = Down(5)
println((u, v))
function swap(c)
    a, b = c
    return (b, a)
end
println(swap(Count(2)))
println(swap((1, 2)))
println(Base.indexed_iterate(Count(4), 1))
println(Base.indexed_iterate(Count(4), 2, 3))
println(Base.indexed_iterate((7, 8), 1))
p, q = (6, 7)
println(p * q)
println(Base.indexed_iterate)
println(repr(Base.indexed_iterate))
println(typeof(Base.indexed_iterate))
println((Base.indexed_iterate, 1))

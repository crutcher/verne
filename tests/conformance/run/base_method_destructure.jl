# Destructuring a program's own iterator (#2064, #2065): Julia's `indexed_iterate` calls the program's
# `iterate`; Verne's builtin defers (R1507) to rc1's `indexed_iterate(I, i)`, run from the small prelude.
struct Count
    n::Int
end
Base.iterate(c::Count, s = 1) = s > c.n ? nothing : (s, s + 1)
a, b = Count(3)
println((a, b))

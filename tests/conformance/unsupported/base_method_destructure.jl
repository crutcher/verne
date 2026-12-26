# Destructuring a program's own iterator (#2064): Julia's `indexed_iterate` calls the program's
# `iterate`, which Verne's builtin can't, and the small prelude has no `indexed_iterate` yet (R1507).
# Lifted by: #2065
struct Count
    n::Int
end
Base.iterate(c::Count, s = 1) = s > c.n ? nothing : (s, s + 1)
a, b = Count(3)
println((a, b))

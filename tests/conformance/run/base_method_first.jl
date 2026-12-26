# Base's `first` of a program's own iterator (#2064, #2065): Verne's builtin can't call the program's
# `iterate`, so the call goes to rc1's generic `first(itr)`, Julia source from the small prelude.
struct Count
    n::Int
end
Base.iterate(c::Count, s = 1) = s > c.n ? nothing : (s, s + 1)
println(first(Count(3)))

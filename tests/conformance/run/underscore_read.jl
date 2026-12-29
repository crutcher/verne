# A name made only of underscores is write-only (#2266): assigning one is no read, and reading one is rc1's
# syntax error, after what runs before it.
_ = 5
__ = 6
(a, _) = (1, 2)
b = _ = 3
for _ in 1:2, j in 1:2
    print(j)
end
println()
kw(; _ = 3) = 4
println(a, b, kw())
f(_) = _
println(f(3))

# A keyword method whose last positional parameter takes the rest (#3138): the plain method passes it to the
# body splatted, as rc1's `#f#kw_body#N(k, f, xs...)`, not as one tuple (test/keywordargs.jl, issues #40964
# and #41416).
f40964(xs::Int...=1; k = 2) = (xs, k)
println(f40964() === ((1,), 2))
println(f40964(7, 8) === ((7, 8), 2))
f41416(a...="a"; b=true) = (b, a)
println(f41416())
println(f41416(33))
println(f41416(1, 2, 3))
h(x, ys...; k = 0) = (x, ys, k)
println(h(1))
println(h(1, 2, 3))
typed(x, ys::Int...; k::Int = 0) = (x, ys, k)
println(typed(1, 2))
unnamed(::Int...; k = 0) = k
println(unnamed(1, 2))
pairs_of((a, b)...; k = 0) = (a, b, k)
println(pairs_of(1, 2))
println(var"#h#kw_body#3"(5, h, 1, 2))

# `first(r, n)` and `last(r, n)` give the whole range when it has fewer than `n` elements
# (`base/abstractarray.jl:507` and `557`).
pages = 7:10
println(first(pages, 2))
println(first(pages, 8))
println(last(pages, 2))
println(last(pages, 8))

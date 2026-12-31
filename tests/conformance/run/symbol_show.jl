# show quotes the name. print writes it literally.
println(repr(:(==)))
println(repr(:(=>)))
println(repr(:(::)))
println(repr(Symbol("a b")))
println((:a, :+, Symbol("a b"), Symbol("x\"y")))
println(Symbol("a b"))
println(Val{Symbol("a b")})
println(Tuple{Val{Symbol("a b")}, T} where T)

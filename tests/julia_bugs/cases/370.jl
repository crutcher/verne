p(s) = Meta.parse(s; raise=false)
expected = p("y = (x'ᵀ)' + 1")
println(expected.head === :(=) && expected.args[2].args[1] === :+)
println(p("y = x'ᵀ' + 1") == expected)

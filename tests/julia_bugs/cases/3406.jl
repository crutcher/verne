name = SubString("test.jl", 1, 7)
println(include_string(Main, "1 + 1", String(name)))
println(include_string(Main, "1 + 1", name))

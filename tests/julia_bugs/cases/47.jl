function assignments(text)
    count(a -> a isa Expr && a.head == :(=), Meta.parseall(text).args)
end
println(assignments("(\"s\")'\nx = 1\n"))
println(assignments("\"s\"'\nx = 1\n"))

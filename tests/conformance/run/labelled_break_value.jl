# `break _ v` (Julia 1.14's labelled jumps, JuliaLang/julia#60481): the innermost loop leaves with the
# value `v`, and `break _` and `continue _` are its plain jumps (#962). A loop left otherwise is `nothing`.
println(1)
r = while true
    break _ 42
end
println(r)
r2 = for i in 1:5
    i > 2 && break _ i * 10
end
println(r2)
r3 = for i in 1:3, j in 1:3
    j == 2 && break _ (i, j)
end
println(r3)
r4 = for i in 1:3
    i == 1 && continue _
    i == 2 && break _
end
println(r4)
r5 = while true
    break _ (while true
        break _ 7
    end) + 1
end
println(r5)
println(for i in 1:2
end)

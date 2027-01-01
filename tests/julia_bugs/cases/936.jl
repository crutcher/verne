function readers()
    local x; fs = []
    for i in 1:3
        x = i
        push!(fs, () -> x)
    end
    [f() for f in fs]
end
println([f() for f in [() -> i for i in 1:3]])
println(readers())

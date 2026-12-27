function v(xs::Vector{Int64})
    s = 0
    for x in xs
        s = s + x
    end
    s
end
v([1, 2, 3])

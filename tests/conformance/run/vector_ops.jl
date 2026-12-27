# The operations of a `Vector{Any}` (#2060), in a function, where a loop's assignments are the function's.
function work()
    v = Any[1, 2, 3]
    push!(v, 4)
    s = 0
    for x in v
        s += x
    end
    println(s, " ", length(v), " ", v[end])
    v[2] = "two"
    println(v[2], " ", pop!(v), " ", length(v))
    w = v
    push!(w, 1.5, :a, nothing)
    println(length(v), " ", v[end - 1], " ", v === w, " ", firstindex(v), " ", lastindex(v))
    println(push!(v) === v, " ", setindex!(v, 0, 1) === v, " ", v[begin])
    v
end
v = work()
println(typeof(v), " ", iterate(v), " ", iterate(v, 9) === nothing, " ", iterate(v, 0) === nothing)
println(v === Any[], " ", Any[] === Any[], " ", (v, 1) === (v, 1), " ", v isa Number)
v[5]
println(v[7])

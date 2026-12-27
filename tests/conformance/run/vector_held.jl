# A vector held by a vector, a tuple, a struct or a NamedTuple is the same vector when it is read back.
v = Any[1, 2]
v[1] = v
println(v[1][1][2], " ", v[1] === v)
t = (v, 5)
println(t[2], " ", t[1] === v, " ", length(t), " ", first(t) === v)
for x in Any[v, 3]
    println(x === v)
end
for (i, x) in ((1, v), (2, Any[7]))
    println(i, " ", length(x))
end
a, b = t
println(a === v, " ", b)
struct Holder
    x
end
h = Holder(v)
push!(h.x, 8)
println(v[3])
mutable struct Box
    x
end
m = Box(v)
m.x = Any[9]
println(m.x[1], " ", length(v))
nt = (a = v, b = 1)
println(nt.b, " ", nt.a === v)
println(typeof(t))

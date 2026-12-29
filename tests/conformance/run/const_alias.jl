# A parametric alias, `const A{T} = …` (#2373, #2474): 1.14 makes it `const A = (… where T)`, a `UnionAll`.
println(1)
const V{T} = Tuple{T}
println(V{Int})

# The whole family of singleton types matches Type, regardless of the binder's name (#3670).
pick(x) = 0
pick(x::UnionAll) = 2
pick(x::Type{Type}) = 1
println(pick(Type{T} where T))
println(pick(Type{Other} where Other))
println(pick(Type{X} where X<:Any))
println(pick(Type{X} where X<:Int))
println(pick(Tuple{X} where X))
println(pick(Type{Int}))
println(typeof(Type{Other} where Other))

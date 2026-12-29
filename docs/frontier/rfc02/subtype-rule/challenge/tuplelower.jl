const X = Tuple{S} where S<:Int
const Y = Tuple{Int}
A = Tuple{T,T} where T>:X
B = Tuple{T,T} where T>:Y
P = Tuple{Int,Float64}
f(::T,::T) where T>:X = :f
g(::T,::T) where T>:Y = :g
println((X==Y, X===Y, isconcretetype(X), isconcretetype(Y)))
println((A,B,A == B,A <: B,B <: A, P <: A,P <: B))
println(((1,2.0) isa A,(1,2.0) isa B,try f(1,2.0) catch e typeof(e) end,try g(1,2.0) catch e typeof(e) end))

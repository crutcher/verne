P = Tuple{Int,Float64}
A = Tuple{T,T} where {S<:Union{},T>:S}
B = Tuple{T,T} where T>:Union{}
C = Tuple{T,T} where {Int<:S<:Int,T>:S}
D = Tuple{T,T} where T>:Int
a(::T,::T) where {S<:Union{},T>:S} = :a
b(::T,::T) where T>:Union{} = :b
c(::T,::T) where {Int<:S<:Int,T>:S} = :c
d(::T,::T) where T>:Int = :d
println((P <: A,A <: B,P <: B, A == B, (1,2.0) isa A, (1,2.0) isa B))
println((P <: C,C <: D,P <: D, C == D, (1,2.0) isa C, (1,2.0) isa D))
println(map(f -> try f(1,2.0) catch e typeof(e) end, (a,b,c,d)))

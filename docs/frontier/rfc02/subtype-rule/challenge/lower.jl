g(::T,::T) where {T>:Real} = :real
f(::T,::T) where {T>:Int} = :int
h(::T,::T) where {T>:Real} = T
G = Tuple{T,T} where {T>:Real}
F = Tuple{T,T} where {T>:Int}
println((Int <: Real, G <: F, F <: G, (1,2.0) isa G, (1,2.0) isa F))
println((g(1,2.0), try f(1,2.0) catch e typeof(e) end, try h(1,2.0) catch e typeof(e) end))

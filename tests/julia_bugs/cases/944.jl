bound(x::S) where {T, S<:T} = S <: T
println(bound(1))
println(bound(Int))

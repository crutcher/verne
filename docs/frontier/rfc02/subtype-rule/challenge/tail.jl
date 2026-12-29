ziptyped(x::T, y::T, outs::Vector{T}...) where T = :typed
zipany(x::T, y::T, outs::Union{Any,Vector{T}}...) where T = :any
A = Tuple{T,T,Vararg{Vector{T}}} where T
B = Tuple{T,T,Vararg{Union{Any,Vector{T}}}} where T
println((A <: B, (1,2.0) isa A, (1,2.0) isa B))
println((try ziptyped(1,2.0) catch e typeof(e) end, try zipany(1,2.0) catch e typeof(e) end))

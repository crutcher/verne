# The inner binder may fail before the outer one writes a slot (#1485).
right(x::Union{T,S}, y::T) where {S,T} = S
println(right(1, true))
nested(x::Tuple{Union{T,S},S}) where {T,S} = (T,S)
println(nested((true,1)))
# The type object pins T. An upper bound relates the two parameters.
bound(x::Type{T}, y::S) where {T,S<:T} = (T,S)
println(bound(Integer,1))
# A lower bound that names S can leave T undefined. These bodies ignore T.
low(x::S, y::T) where {S,T>:S} = S
println(low(1,2))
# Julia 1.14.0-rc1 test/subtype.jl:1716–1718.
f26453(x::T,y::T) where {S,T>:S} = 0
println(f26453(1,2))
println(f26453(1,""))

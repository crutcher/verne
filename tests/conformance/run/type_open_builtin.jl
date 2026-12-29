# `Type{X}` of an open type (#1236): rc1's `jl_wrap_Type` normalizes no parameter, and keeps a builtin type
# name's wrapper or alias as it is. A method over one defines; calling it is #1503's.
S = TypeVar(:S, Integer)
println(Type{Vector})
println(Type{AbstractArray})
println(Type{Ref{S}})
println(Type{Union{S, Int}})
println(Type{Tuple{S}})
println(typeof(Type{Vector}))
println(Type{Vector} === Type{Vector})
f(::Type{Vector}) = 1
println("defined")
